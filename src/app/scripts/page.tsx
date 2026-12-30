"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import type { Script } from "@/lib/hub";
import { Dialog } from "@/components/Dialog";
import { Field } from "@/components/AuthLayout";
import { CenterMessage, Loading, NotConfigured, PageHeader, Shell } from "@/components/Shell";

type Data = { scripts: Script[] } | { error: string };

async function fetchData(): Promise<Data> {
  const sb = getSupabase();
  if (!sb) return { error: "Not connected." };
  const { data, error } = await sb.from("scripts").select("*").order("category").order("position").order("created_at");
  if (error) return { error: error.message };
  return { scripts: data as Script[] };
}

/** "5. R: Objection …" → { num: "5", name: "R: Objection …" } */
function splitTitle(title: string) {
  const m = title.match(/^(\d+)\.\s*(.*)$/);
  return m ? { num: m[1], name: m[2] } : { num: null, name: title };
}

const TAB_KEY = "scripts-tab";

export default function ScriptsPage() {
  const auth = useAuth("user");
  const { user, profile } = auth;
  const isAdmin = profile?.role === "admin";

  const [scripts, setScripts] = useState<Script[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<string | null>(() => {
    try {
      return localStorage.getItem(TAB_KEY);
    } catch {
      return null;
    }
  });
  const [query, setQuery] = useState("");
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Script | "new" | null>(null);

  const apply = useCallback((d: Data) => {
    if ("error" in d) return setError(d.error);
    setError(null);
    setScripts(d.scripts);
  }, []);
  const reload = useCallback(() => fetchData().then(apply), [apply]);
  useEffect(() => {
    if (user) fetchData().then(apply);
  }, [user, apply]);

  // Tabs in the order they were first added (the pitch before its objections).
  const categories = useMemo(() => {
    const first = new Map<string, string>();
    for (const s of scripts ?? []) if (!first.has(s.category) || s.created_at < first.get(s.category)!) first.set(s.category, s.created_at);
    return [...first.keys()].sort((a, b) => first.get(a)!.localeCompare(first.get(b)!));
  }, [scripts]);
  const active = tab && categories.includes(tab) ? tab : (categories[0] ?? null);
  const q = query.trim().toLowerCase();

  function pickTab(c: string) {
    setTab(c);
    setQuery("");
    try {
      localStorage.setItem(TAB_KEY, c);
    } catch {
      /* storage off */
    }
  }

  function toggle(id: string, force?: boolean) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      const open = force ?? !next.has(id);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function openAndScroll(id: string) {
    toggle(id, true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.getElementById(`script-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })),
    );
  }

  async function remove(s: Script) {
    const sb = getSupabase();
    if (!sb || !window.confirm(`Delete "${s.title}"?`)) return;
    const { error } = await sb.from("scripts").delete().eq("id", s.id);
    if (error) return setError("Couldn't delete it.");
    reload();
  }

  if (!auth.configured) return <NotConfigured />;
  if (auth.loading || !user) return <Loading />;
  if (auth.profileError) return <CenterMessage title="Account not ready">{auth.profileError}</CenterMessage>;

  const inTab = (scripts ?? []).filter((s) => s.category === active);
  const isFlow = inTab.length > 0 && inTab.every((s) => !s.section);
  const sections = isFlow ? [] : [...new Set(inTab.map((s) => s.section ?? "More"))];
  const results = q
    ? (scripts ?? []).filter((s) => `${s.title} ${s.body} ${s.category} ${s.section ?? ""}`.toLowerCase().includes(q))
    : [];

  const cardProps = (s: Script) => ({
    s,
    isAdmin,
    open: openIds.has(s.id),
    onToggle: () => toggle(s.id),
    onEdit: () => setEditing(s),
    onDelete: () => remove(s),
  });

  return (
    <Shell profile={profile} onSignOut={auth.signOut} current="scripts">
      <PageHeader
        trail="At the door"
        title="Scripts"
        sub={scripts === null ? "Loading…" : "Your pitch and objection handling, in order."}
        action={
          isAdmin && (
            <button className="btn btn-primary" onClick={() => setEditing("new")}>
              <Plus size={18} aria-hidden /> New script
            </button>
          )
        }
      />
      {error && <p className="text-danger mb-4">{error}</p>}

      {scripts !== null && scripts.length > 0 && (
        <div className="sticky-filter">
          <div className="script-tabs" role="tablist" aria-label="Script sets">
            {categories.map((c) => (
              <button
                key={c}
                role="tab"
                aria-selected={!q && c === active}
                className={`script-tab ${!q && c === active ? "is-active" : ""}`}
                onClick={() => pickTab(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <label className="search-box mt-3">
            <Search size={18} className="text-muted" aria-hidden />
            <input
              type="search"
              placeholder="Search every script"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search every script"
            />
          </label>
        </div>
      )}

      {scripts !== null && scripts.length === 0 && (
        <div className="card p-8 text-center">
          <p className="display text-xl">No scripts yet</p>
          <p className="text-muted mt-1">
            {isAdmin ? "Add your pitch and your objection handling." : "Your manager's scripts will show up here."}
          </p>
        </div>
      )}

      {q && (
        <section className="mt-5">
          <p className="text-muted text-sm mb-3">
            {results.length === 0 ? "Nothing matches that search." : `${results.length} match${results.length === 1 ? "" : "es"}`}
          </p>
          <ul className="space-y-3">
            {results.map((s) => (
              <ScriptCard key={s.id} {...cardProps(s)} context={s.category} />
            ))}
          </ul>
        </section>
      )}

      {!q && isFlow && (
        <section className="mt-5">
          <p className="text-muted text-sm mb-4">Say it in this order. Tap a step to open it.</p>
          <ol className="script-flow">
            {inTab.map((s, i) => {
              const next = inTab[i + 1];
              return (
                <ScriptCard
                  key={s.id}
                  {...cardProps(s)}
                  flow
                  onNext={next ? () => (toggle(s.id, false), openAndScroll(next.id)) : undefined}
                  nextLabel={next ? splitTitle(next.title).name : undefined}
                />
              );
            })}
          </ol>
        </section>
      )}

      {!q && !isFlow && (
        <ul className="space-y-3 mt-5">
          {sections.map((sec) => {
            const items = inTab.filter((s) => (s.section ?? "More") === sec);
            const key = `sec:${active}:${sec}`;
            return (
              <SectionDrop key={key} title={sec} count={items.length} open={openIds.has(key)} onToggle={() => toggle(key)}>
                {items.length === 1 ? (
                  <ScriptCard {...cardProps(items[0])} bare />
                ) : (
                  <>
                    {items.length >= 4 && <JumpRow items={items} section={sec} />}
                    <div className="script-parts">
                      {items.map((s) => (
                        <ScriptCard key={s.id} {...cardProps(s)} part />
                      ))}
                    </div>
                  </>
                )}
              </SectionDrop>
            );
          })}
        </ul>
      )}

      {isAdmin && (
        <ScriptForm
          key={editing === "new" ? "new" : (editing?.id ?? "none")}
          open={editing !== null}
          initial={editing === "new" ? null : editing}
          scripts={scripts ?? []}
          defaultCategory={active ?? ""}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </Shell>
  );
}

/** Short label for a jump button: "T: Twist arsenal" → "T"; the section's own overview card → "Overview". */
function jumpLabel(title: string, section: string) {
  const { name } = splitTitle(title);
  if (name.trim().toLowerCase() === section.trim().toLowerCase()) return "Overview";
  const pre = name.split(":")[0].trim();
  return name.includes(":") && pre.length <= 12 ? pre : name;
}

function JumpRow({ items, section }: { items: Script[]; section: string }) {
  const seen = new Set<string>();
  const jumps = items
    .map((s) => ({ id: s.id, label: jumpLabel(s.title, section) }))
    .filter((j) => (seen.has(j.label) ? false : (seen.add(j.label), true)));
  return (
    <div className="jump-row" aria-label={`Jump to a part of ${section}`}>
      {jumps.map((j) => (
        <button
          key={j.id}
          type="button"
          className="jump-btn"
          onClick={() => document.getElementById(`script-${j.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          {j.label}
        </button>
      ))}
    </div>
  );
}

function SectionDrop({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <li className={`script-group ${open ? "is-open" : ""}`}>
      <button className="script-group-head" onClick={onToggle} aria-expanded={open}>
        <span className="flex-1 min-w-0">
          <span className="script-group-title">{title}</span>
          {count > 1 && <span className="script-group-count">{count} parts</span>}
        </span>
        <ChevronDown size={22} className="script-chev" aria-hidden />
      </button>
      {open && <div className="script-group-body">{children}</div>}
    </li>
  );
}

function ScriptCard({
  s,
  isAdmin,
  open,
  onToggle,
  onEdit,
  onDelete,
  flow,
  nested,
  bare,
  part,
  onNext,
  nextLabel,
  context,
}: {
  s: Script;
  isAdmin: boolean;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  flow?: boolean;
  nested?: boolean;
  /** Only card in its section: show the script right away, no second dropdown. */
  bare?: boolean;
  /** One of several parts shown all at once inside an open section. */
  part?: boolean;
  onNext?: () => void;
  nextLabel?: string;
  context?: string;
}) {
  const [copied, setCopied] = useState(false);
  const { num, name } = splitTitle(s.title);

  const actions = (
    <div className="flex flex-wrap items-center gap-2 mt-3">
      <button className={`btn !py-2 text-sm ${copied ? "btn-copied" : "btn-quiet border border-line"}`} onClick={copy}>
        {copied ? <Check size={16} strokeWidth={3} aria-hidden /> : <Copy size={16} aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </button>
      {onNext && (
        <button className="btn btn-secondary !py-2 text-sm" onClick={onNext} aria-label={`Next step: ${nextLabel}`}>
          Next step <ArrowRight size={16} aria-hidden />
        </button>
      )}
      {isAdmin && (
        <span className="ml-auto flex">
          <button className="icon-btn" onClick={onEdit} aria-label={`Edit ${s.title}`}>
            <Pencil size={17} aria-hidden />
          </button>
          <button className="icon-btn" onClick={onDelete} aria-label={`Delete ${s.title}`}>
            <Trash2 size={17} aria-hidden />
          </button>
        </span>
      )}
    </div>
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(s.body);
      setCopied(true);
      try {
        navigator.vibrate?.(8);
      } catch {
        /* no haptics */
      }
      setTimeout(() => setCopied(false), 1600);
    } catch {
      window.prompt("Copy this script:", s.body);
    }
  }

  if (part) {
    return (
      <section id={`script-${s.id}`} className="script-part">
        <h3 className="script-part-title">
          {num && <span className="script-num">{num}</span>}
          <span>{name}</span>
        </h3>
        {s.body && <ScriptBody text={s.body} />}
        {actions}
      </section>
    );
  }

  if (bare) {
    return (
      <div id={`script-${s.id}`} className="px-1">
        {s.body && <ScriptBody text={s.body} />}
        {actions}
      </div>
    );
  }

  return (
    <li
      id={`script-${s.id}`}
      className={`script-card ${flow ? "is-flow" : ""} ${nested ? "is-nested" : ""} ${open ? "is-open" : ""}`}
    >
      {flow && (
        <span className="script-step" aria-hidden>
          {num ?? "•"}
        </span>
      )}
      <div className="script-card-inner">
        <div className="flex items-start gap-1">
          <button className="script-head" onClick={onToggle} aria-expanded={open}>
            {!flow && num && <span className="script-num">{num}</span>}
            <span className="flex-1 min-w-0">
              {context && <span className="block text-xs text-muted mb-0.5">{context}</span>}
              <span className="font-semibold text-[17px] leading-snug">{name}</span>
            </span>
            <ChevronDown size={20} className="script-chev" aria-hidden />
          </button>
        </div>
        {open && (
          <div className="script-open">
            {s.body && <ScriptBody text={s.body} />}
            {actions}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * Paragraph styles, from how the scripts are written:
 *  (whole paragraph in parentheses) → coaching note, not said out loud
 *  (Label) "words…"                 → labelled line
 *  SHORT ALL-CAPS LINE               → sub-heading
 *  anything else                     → said out loud
 */
function ScriptBody({ text }: { text: string }) {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <div className="script-body">
      {paras.map((p, i) => {
        const links = (t: string) => t;
        if (/^\([^]*\)$/.test(p) && !/^\([^)]*\)\s+\S/.test(p)) {
          return (
            <p key={i} className="script-note">
              {links(p.slice(1, -1))}
            </p>
          );
        }
        const lab = p.match(/^\(([^)]{1,40})\)\s+([^]+)$/);
        if (lab) {
          return (
            <p key={i} className="script-say">
              <span className="script-label">{lab[1]}</span>
              {links(lab[2])}
            </p>
          );
        }
        if (p.length < 60 && p === p.toUpperCase() && /[A-Z]/.test(p)) {
          return (
            <p key={i} className="script-sub">
              {p}
            </p>
          );
        }
        return (
          <p key={i} className="script-say">
            {links(p)}
          </p>
        );
      })}
    </div>
  );
}

function ScriptForm({
  open,
  initial,
  scripts,
  defaultCategory,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Script | null;
  scripts: Script[];
  defaultCategory: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState(initial?.category ?? defaultCategory);
  const [section, setSection] = useState(initial?.section ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const categories = [...new Set(scripts.map((s) => s.category))];
  const sections = [...new Set(scripts.filter((s) => s.category === category && s.section).map((s) => s.section as string))];

  async function save(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const cat = category.trim() || "General";
    const row = { category: cat, section: section.trim() || null, title: title.trim(), body: body.trim() };
    const position = initial
      ? undefined
      : Math.max(-1, ...scripts.filter((s) => s.category === cat).map((s) => s.position)) + 1;
    const { error } = initial
      ? await sb.from("scripts").update(row).eq("id", initial.id)
      : await sb.from("scripts").insert({ ...row, position });
    setBusy(false);
    if (error) return setErr("Couldn't save. Try again.");
    onSaved();
  }

  return (
    <Dialog open={open} onClose={onClose} title={initial ? "Edit script" : "New script"}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Tab" hint="Like Fiber pitch or Fiber objections. Pick one or type a new one.">
          <input className="field" list="script-cats" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={40} />
          <datalist id="script-cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Section (optional)" hint="Leave empty on every card in a tab to show it as step-by-step.">
          <input className="field" list="script-secs" value={section} onChange={(e) => setSection(e.target.value)} maxLength={60} />
          <datalist id="script-secs">
            {sections.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Title" hint='Start with a number, like "6. Price sheet", to set its step.'>
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required />
        </Field>
        <Field label="Script" hint="Put coaching notes in (parentheses) on their own line.">
          <textarea className="field min-h-48" value={body} onChange={(e) => setBody(e.target.value)} maxLength={20000} />
        </Field>
        {err && <p className="text-danger text-sm">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy || !title.trim()}>
          {busy ? "Saving…" : initial ? "Save changes" : "Add script"}
        </button>
      </form>
    </Dialog>
  );
}
