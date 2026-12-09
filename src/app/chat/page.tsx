"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ChevronDown, Hash, Megaphone, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { useMembers, type Member } from "@/lib/members";
import { local, type Channel, type Message } from "@/lib/hub";
import { Linkify, dayLabel, timeLabel } from "@/lib/text";
import { Avatar } from "@/components/Avatar";
import { BottomSheet } from "@/components/BottomSheet";
import { Dialog } from "@/components/Dialog";
import { CenterMessage, Loading, NotConfigured, Shell } from "@/components/Shell";
import { Field } from "@/components/AuthLayout";

const PAGE = 80;
const GROUP_GAP_MS = 5 * 60 * 1000;

export default function ChatPage() {
  const auth = useAuth("user");
  const { user, profile } = auth;
  const isAdmin = profile?.role === "admin";
  const { members, refresh: refreshMembers } = useMembers(!!user);

  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [unread, setUnread] = useState<Set<string>>(new Set());
  const [listOpen, setListOpen] = useState(false);
  const [newChannelOpen, setNewChannelOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const membersRef = useRef(members);
  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  const active = channels?.find((c) => c.id === activeId) ?? null;

  // ---------- Channels + unread dots ----------
  const applyChannels = useCallback(
    (res: ChannelsResult) => {
      if ("error" in res) return setError(res.error);
      const list = res.channels;
      setChannels(list);
      const lastRead = local.get<Record<string, string>>("hub.lastRead", {});
      const dots = new Set<string>();
      for (const m of res.recent) {
        if (m.user_id !== user?.id && (!lastRead[m.channel_id] || m.created_at > lastRead[m.channel_id])) {
          dots.add(m.channel_id);
        }
      }
      setActiveId((cur) => {
        if (cur && list.some((c) => c.id === cur)) return cur;
        const saved = local.get<string | null>("hub.channel", null);
        return (
          list.find((c) => c.id === saved)?.id ?? list.find((c) => c.name === "general")?.id ?? list[0]?.id ?? null
        );
      });
      setUnread(dots);
    },
    [user?.id],
  );
  const loadChannels = useCallback(() => fetchChannels().then(applyChannels), [applyChannels]);

  useEffect(() => {
    if (user) fetchChannels().then(applyChannels);
  }, [user, applyChannels]);

  // The open channel is read; clear its dot.
  useEffect(() => {
    if (!activeId) return;
    markRead(activeId);
  }, [activeId, unread]);
  const visibleUnread = useMemo(() => {
    if (!activeId || !unread.has(activeId)) return unread;
    const n = new Set(unread);
    n.delete(activeId);
    return n;
  }, [unread, activeId]);

  // ---------- Messages for the open channel ----------
  useEffect(() => {
    activeRef.current = activeId;
    if (!activeId) return;
    local.set("hub.channel", activeId);
    const sb = getSupabase();
    if (!sb) return;
    let alive = true;
    sb.from("messages")
      .select("*")
      .eq("channel_id", activeId)
      .order("created_at", { ascending: false })
      .limit(PAGE)
      .then(({ data, error }) => {
        if (!alive) return;
        setLoadedFor(activeId);
        if (error) return setError(error.message);
        const rows = (data as Message[]).reverse();
        setMessages(rows);
        setHasMore(rows.length === PAGE);
        stickToBottom.current = true;
      });
    return () => {
      alive = false;
    };
  }, [activeId]);

  async function loadOlder() {
    const sb = getSupabase();
    if (!sb || !activeId || messages.length === 0) return;
    const el = scrollRef.current;
    const prevHeight = el?.scrollHeight ?? 0;
    const { data } = await sb
      .from("messages")
      .select("*")
      .eq("channel_id", activeId)
      .lt("created_at", messages[0].created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    const older = ((data as Message[]) ?? []).reverse();
    setHasMore(older.length === PAGE);
    setMessages((m) => [...older, ...m]);
    requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight - prevHeight;
    });
  }

  // ---------- Live updates ----------
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !user) return;
    const sub = sb
      .channel("hub-messages")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (payload) => {
        if (payload.eventType === "INSERT") {
          const row = payload.new as Message;
          if (!membersRef.current.has(row.user_id)) refreshMembers();
          if (row.channel_id === activeRef.current) {
            setMessages((list) => {
              if (list.some((m) => m.id === row.id)) return list;
              // Replace my own optimistic copy if it's still pending.
              const i = list.findIndex((m) => m.pending && m.user_id === row.user_id && m.body === row.body);
              if (i >= 0) return [...list.slice(0, i), row, ...list.slice(i + 1)];
              return [...list, row];
            });
            markRead(row.channel_id);
          } else if (row.user_id !== user.id) {
            setUnread((u) => new Set(u).add(row.channel_id));
          }
        } else if (payload.eventType === "UPDATE") {
          const row = payload.new as Message;
          setMessages((list) => list.map((m) => (m.id === row.id ? row : m)));
        } else if (payload.eventType === "DELETE") {
          const id = (payload.old as Partial<Message>).id;
          setMessages((list) => list.filter((m) => m.id !== id));
        }
      })
      .subscribe();
    return () => {
      sb.removeChannel(sub);
    };
  }, [user, refreshMembers]);

  // ---------- Scrolling ----------

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
      setShowJump(false);
    } else {
      setShowJump(true);
    }
  }, [messages]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stickToBottom.current = near;
    if (near) setShowJump(false);
  }

  function jumpDown() {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    stickToBottom.current = true;
    setShowJump(false);
  }

  // ---------- Sending ----------
  async function send(body: string) {
    const sb = getSupabase();
    if (!sb || !user || !activeId) return false;
    const temp: Message = {
      id: `tmp-${crypto.randomUUID()}`,
      channel_id: activeId,
      user_id: user.id,
      body,
      created_at: new Date().toISOString(),
      edited_at: null,
      pending: true,
    };
    stickToBottom.current = true;
    setMessages((m) => [...m, temp]);
    const { data, error } = await sb.from("messages").insert({ channel_id: activeId, body }).select().single();
    if (error) {
      setMessages((m) => m.filter((x) => x.id !== temp.id));
      setError(
        error.message.includes("row-level security")
          ? "You can't post in this channel."
          : "Message didn't send. Check your connection and try again.",
      );
      return false;
    }
    const real = data as Message;
    setMessages((list) =>
      list.some((m) => m.id === real.id) ? list.filter((m) => m.id !== temp.id) : list.map((m) => (m.id === temp.id ? real : m)),
    );
    return true;
  }

  async function editMessage(id: string, body: string) {
    const sb = getSupabase();
    if (!sb) return;
    const { data, error } = await sb.from("messages").update({ body }).eq("id", id).select().single();
    if (error) return setError("Couldn't save that edit.");
    setMessages((list) => list.map((m) => (m.id === id ? (data as Message) : m)));
  }

  async function deleteMessage(id: string) {
    const sb = getSupabase();
    if (!sb || !window.confirm("Delete this message?")) return;
    const { error } = await sb.from("messages").delete().eq("id", id);
    if (error) return setError("Couldn't delete that message.");
    setMessages((list) => list.filter((m) => m.id !== id));
  }

  // ---------- Channel admin ----------
  async function deleteChannel(c: Channel) {
    const sb = getSupabase();
    if (!sb || !window.confirm(`Delete #${c.name} and every message in it? This can't be undone.`)) return;
    const { error } = await sb.from("channels").delete().eq("id", c.id);
    if (error) return setError("Couldn't delete the channel.");
    setActiveId(null);
    loadChannels();
  }

  function pick(id: string) {
    markRead(id);
    setUnread((u) => {
      if (!u.has(id)) return u;
      const n = new Set(u);
      n.delete(id);
      return n;
    });
    setActiveId(id);
    setListOpen(false);
  }

  // ---------- Render ----------
  if (!auth.configured) return <NotConfigured />;
  if (auth.loading || !user) return <Loading />;
  if (auth.profileError) return <CenterMessage title="Account not ready">{auth.profileError}</CenterMessage>;

  const canPost = !!active && (!active.admin_only || isAdmin);
  const channelList = channels && (
    <ChannelList
      channels={channels}
      activeId={activeId}
      unread={visibleUnread}
      onPick={pick}
      onAdd={isAdmin ? () => setNewChannelOpen(true) : undefined}
    />
  );

  return (
    <Shell profile={profile} onSignOut={auth.signOut} current="chat" flush>
      <div className="chat">
        <aside className="chat-channels">{channelList}</aside>

        <section className="chat-main">
          <header className="chat-head">
            <button className="chat-title lg:pointer-events-none" onClick={() => setListOpen(true)}>
              {active?.admin_only ? <Megaphone size={18} aria-hidden /> : <Hash size={18} aria-hidden />}
              <span className="truncate">{active?.name ?? "Chat"}</span>
              <ChevronDown size={16} className="lg:hidden shrink-0 text-muted" aria-hidden />
              {visibleUnread.size > 0 && <span className="unread-dot lg:hidden" aria-label="New messages elsewhere" />}
            </button>
            {active?.topic && <p className="chat-topic">{active.topic}</p>}
            {isAdmin && active && (
              <button className="icon-btn ml-auto shrink-0" onClick={() => deleteChannel(active)} aria-label={`Delete #${active.name}`} title="Delete channel">
                <Trash2 size={17} aria-hidden />
              </button>
            )}
          </header>

          <div className="chat-scroll" ref={scrollRef} onScroll={onScroll}>
            {hasMore && (
              <div className="text-center py-3">
                <button className="chip" onClick={loadOlder}>
                  Load earlier messages
                </button>
              </div>
            )}
            {loadedFor === activeId && messages.length === 0 && active && <EmptyChannel channel={active} canPost={canPost} />}
            <MessageList
              messages={messages}
              members={members}
              meId={user.id}
              isAdmin={isAdmin}
              onEdit={editMessage}
              onDelete={deleteMessage}
            />
          </div>

          {showJump && (
            <button className="jump-pill" onClick={jumpDown}>
              <ArrowDown size={15} aria-hidden /> New messages
            </button>
          )}

          {error && (
            <p className="chat-error" role="alert">
              {error}{" "}
              <button className="underline font-semibold" onClick={() => setError(null)}>
                Dismiss
              </button>
            </p>
          )}

          {active &&
            (canPost ? (
              <Composer key={active.id} channelName={active.name} onSend={send} />
            ) : (
              <p className="chat-readonly">Only admins can post in #{active.name}.</p>
            ))}
        </section>
      </div>

      <BottomSheet open={listOpen} onClose={() => setListOpen(false)} label="Channels">
        {channelList}
      </BottomSheet>

      {isAdmin && (
        <NewChannelDialog
          open={newChannelOpen}
          onClose={() => setNewChannelOpen(false)}
          nextPosition={(channels?.length ?? 0) + 1}
          onCreated={(id) => {
            setNewChannelOpen(false);
            loadChannels().then(() => pick(id));
          }}
        />
      )}
    </Shell>
  );
}

type ChannelsResult =
  | { channels: Channel[]; recent: Pick<Message, "channel_id" | "user_id" | "created_at">[] }
  | { error: string };

async function fetchChannels(): Promise<ChannelsResult> {
  const sb = getSupabase();
  if (!sb) return { error: "Not connected." };
  const [ch, recent] = await Promise.all([
    sb.from("channels").select("*").order("position").order("created_at"),
    sb.from("messages").select("channel_id, user_id, created_at").order("created_at", { ascending: false }).limit(300),
  ]);
  if (ch.error) return { error: ch.error.message };
  return { channels: ch.data as Channel[], recent: (recent.data ?? []) as Pick<Message, "channel_id" | "user_id" | "created_at">[] };
}

function markRead(channelId: string) {
  const lastRead = local.get<Record<string, string>>("hub.lastRead", {});
  lastRead[channelId] = new Date().toISOString();
  local.set("hub.lastRead", lastRead);
}

// ---------- Channel list ----------
function ChannelList({
  channels,
  activeId,
  unread,
  onPick,
  onAdd,
}: {
  channels: Channel[];
  activeId: string | null;
  unread: Set<string>;
  onPick: (id: string) => void;
  onAdd?: () => void;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center px-2 pt-1 pb-2">
        <h2 className="label-cond text-sm text-muted flex-1">Channels</h2>
        {onAdd && (
          <button className="icon-btn !w-8 !h-8" onClick={onAdd} aria-label="New channel" title="New channel">
            <Plus size={18} aria-hidden />
          </button>
        )}
      </div>
      {channels.map((c) => {
        const isActive = c.id === activeId;
        const isUnread = unread.has(c.id) && !isActive;
        return (
          <button
            key={c.id}
            className={`channel-link ${isActive ? "is-active" : ""} ${isUnread ? "is-unread" : ""}`}
            onClick={() => onPick(c.id)}
            aria-current={isActive ? "true" : undefined}
          >
            {c.admin_only ? <Megaphone size={17} aria-hidden /> : <Hash size={17} aria-hidden />}
            <span className="truncate flex-1 text-left">{c.name}</span>
            {isUnread && <span className="unread-dot" aria-label="New messages" />}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Messages ----------
function MessageList({
  messages,
  members,
  meId,
  isAdmin,
  onEdit,
  onDelete,
}: {
  messages: Message[];
  members: Map<string, Member>;
  meId: string;
  isAdmin: boolean;
  onEdit: (id: string, body: string) => void;
  onDelete: (id: string) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <ol className="pb-2">
      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at);
        const grouped =
          !!prev &&
          !newDay &&
          prev.user_id === m.user_id &&
          new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < GROUP_GAP_MS;
        const author = members.get(m.user_id);
        const person = { id: m.user_id, full_name: author?.full_name ?? "", email: "" };
        const mine = m.user_id === meId;
        const canDelete = (mine || isAdmin) && !m.pending;
        return (
          <Fragment key={m.id}>
            {newDay && (
              <li className="day-divider" aria-label={dayLabel(m.created_at)}>
                <span>{dayLabel(m.created_at)}</span>
              </li>
            )}
            <li
              className={`msg ${grouped ? "is-grouped" : ""} ${m.pending ? "is-pending" : ""} ${selected === m.id ? "is-selected" : ""}`}
              onClick={() => setSelected((s) => (s === m.id ? null : m.id))}
            >
              <div className="msg-gutter">
                {grouped ? (
                  <span className="msg-time-hover">{timeLabel(m.created_at)}</span>
                ) : (
                  <Avatar person={person} size={38} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                {!grouped && (
                  <p className="msg-meta">
                    <span className="font-semibold text-ink">{author?.full_name || "Someone"}</span>
                    {author?.role === "admin" && <span className="badge badge-ok !py-0">Admin</span>}
                    <span className="text-xs text-muted">{timeLabel(m.created_at)}</span>
                  </p>
                )}
                {editing === m.id ? (
                  <EditBox
                    initial={m.body}
                    onCancel={() => setEditing(null)}
                    onSave={(body) => {
                      setEditing(null);
                      if (body !== m.body) onEdit(m.id, body);
                    }}
                  />
                ) : (
                  <p className="prose-text msg-body">
                    <Linkify text={m.body} />
                    {m.edited_at && <span className="text-xs text-muted"> (edited)</span>}
                  </p>
                )}
              </div>
              {(mine || canDelete) && editing !== m.id && !m.pending && (
                <div className="msg-actions" onClick={(e) => e.stopPropagation()}>
                  {mine && (
                    <button className="icon-btn !w-8 !h-8" onClick={() => setEditing(m.id)} aria-label="Edit message">
                      <Pencil size={15} aria-hidden />
                    </button>
                  )}
                  {canDelete && (
                    <button className="icon-btn !w-8 !h-8" onClick={() => onDelete(m.id)} aria-label="Delete message">
                      <Trash2 size={15} aria-hidden />
                    </button>
                  )}
                </div>
              )}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

function EditBox({ initial, onSave, onCancel }: { initial: string; onSave: (b: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initial);
  return (
    <div onClick={(e) => e.stopPropagation()} className="mt-1">
      <textarea
        className="field !py-2 text-[15px]"
        value={value}
        autoFocus
        rows={Math.min(6, value.split("\n").length + 1)}
        maxLength={4000}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && !e.shiftKey && value.trim()) {
            e.preventDefault();
            onSave(value.trim());
          }
        }}
      />
      <div className="flex gap-2 mt-2 text-sm">
        <button className="btn btn-primary !py-1.5 !px-3 text-sm" disabled={!value.trim()} onClick={() => onSave(value.trim())}>
          Save
        </button>
        <button className="btn btn-quiet !py-1.5 !px-3 text-sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function EmptyChannel({ channel, canPost }: { channel: Channel; canPost: boolean }) {
  return (
    <div className="px-4 pt-10 pb-6">
      <div className="channel-hero">
        {channel.admin_only ? <Megaphone size={28} aria-hidden /> : <Hash size={28} aria-hidden />}
      </div>
      <h2 className="display text-2xl mt-3">Welcome to #{channel.name}</h2>
      <p className="text-muted mt-1">
        {channel.topic || "This is the start of the channel."} {canPost ? "Say something to get it going." : ""}
      </p>
    </div>
  );
}

// ---------- Composer ----------
function Composer({ channelName, onSend }: { channelName: string; onSend: (body: string) => Promise<boolean> }) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const isTouch = useMemo(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const body = value.trim();
    if (!body) return;
    setValue("");
    const ok = await onSend(body);
    if (!ok) setValue(body);
    ref.current?.focus();
  }

  return (
    <form className="chat-composer" onSubmit={submit}>
      <textarea
        ref={ref}
        className="composer-input"
        rows={1}
        maxLength={4000}
        placeholder={`Message #${channelName}`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !isTouch && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        aria-label={`Message #${channelName}`}
      />
      <button className="send-btn" disabled={!value.trim()} aria-label="Send">
        <Send size={18} aria-hidden />
      </button>
    </form>
  );
}

// ---------- New channel ----------
function NewChannelDialog({
  open,
  onClose,
  onCreated,
  nextPosition,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
  nextPosition: number;
}) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [adminOnly, setAdminOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const slug = name.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);

  async function create(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || !slug) return;
    setBusy(true);
    setErr(null);
    const { data, error } = await sb
      .from("channels")
      .insert({ name: slug, topic: topic.trim(), admin_only: adminOnly, position: nextPosition })
      .select()
      .single();
    setBusy(false);
    if (error) return setErr(error.message.includes("duplicate") ? `#${slug} already exists.` : "Couldn't create the channel.");
    setName("");
    setTopic("");
    setAdminOnly(false);
    onCreated((data as Channel).id);
  }

  return (
    <Dialog open={open} onClose={onClose} title="New channel">
      <form onSubmit={create} className="space-y-4">
        <Field label="Name" hint={slug ? `Shows as #${slug}` : "Lowercase, dashes for spaces."}>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required autoFocus />
        </Field>
        <Field label="What's it for? (optional)">
          <input className="field" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} />
        </Field>
        <label className="flex items-center gap-3 text-sm font-medium">
          <input type="checkbox" className="w-5 h-5 accent-[var(--color-ridge)]" checked={adminOnly} onChange={(e) => setAdminOnly(e.target.checked)} />
          Only admins can post (like #announcements)
        </label>
        {err && <p className="text-danger text-sm">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy || !slug}>
          {busy ? "Creating…" : "Create channel"}
        </button>
      </form>
    </Dialog>
  );
}
