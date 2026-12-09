"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, ChevronDown, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { activeReps, useMembers, type Member } from "@/lib/members";
import type { Assignment, Submission } from "@/lib/hub";
import { Linkify, dueInfo, safeUrl, shortDate } from "@/lib/text";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { Dialog } from "@/components/Dialog";
import { Field } from "@/components/AuthLayout";
import { CenterMessage, Loading, NotConfigured, PageHeader, Shell } from "@/components/Shell";

type Data = { assignments: Assignment[]; submissions: Submission[] } | { error: string };

async function fetchData(): Promise<Data> {
  const sb = getSupabase();
  if (!sb) return { error: "Not connected." };
  const [a, s] = await Promise.all([
    sb.from("assignments").select("*").eq("archived", false).order("due_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }),
    sb.from("assignment_submissions").select("*"),
  ]);
  if (a.error || s.error) return { error: (a.error || s.error)!.message };
  return { assignments: a.data as Assignment[], submissions: s.data as Submission[] };
}

export default function AssignmentsPage() {
  const auth = useAuth("user");
  const { user, profile } = auth;
  const isAdmin = profile?.role === "admin";
  const { members } = useMembers(!!user);

  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [subs, setSubs] = useState<Submission[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Assignment | "new" | null>(null);
  const [completing, setCompleting] = useState<Assignment | null>(null);
  const [showDone, setShowDone] = useState(false);

  const apply = useCallback((d: Data) => {
    if ("error" in d) return setError(d.error);
    setError(null);
    setAssignments(d.assignments);
    setSubs(d.submissions);
  }, []);
  const reload = useCallback(() => fetchData().then(apply), [apply]);

  useEffect(() => {
    if (user) fetchData().then(apply);
  }, [user, apply]);

  const mine = useMemo(() => new Map(subs.filter((s) => s.user_id === user?.id).map((s) => [s.assignment_id, s])), [subs, user?.id]);
  const reps = useMemo(() => activeReps(members), [members]);

  async function undo(a: Assignment) {
    const sb = getSupabase();
    if (!sb || !user) return;
    const { error } = await sb.from("assignment_submissions").delete().eq("assignment_id", a.id).eq("user_id", user.id);
    if (error) return setError("Couldn't undo that.");
    setSubs((s) => s.filter((x) => !(x.assignment_id === a.id && x.user_id === user.id)));
  }

  async function remove(a: Assignment) {
    const sb = getSupabase();
    if (!sb || !window.confirm(`Delete "${a.title}"? Everyone's check-offs for it go too.`)) return;
    const { error } = await sb.from("assignments").delete().eq("id", a.id);
    if (error) return setError("Couldn't delete it.");
    reload();
  }

  if (!auth.configured) return <NotConfigured />;
  if (auth.loading || !user) return <Loading />;
  if (auth.profileError) return <CenterMessage title="Account not ready">{auth.profileError}</CenterMessage>;

  const list = assignments ?? [];
  const todo = list.filter((a) => !mine.has(a.id));
  const done = list.filter((a) => mine.has(a.id));
  // Admins see everything in one list; reps see To do / Done.
  const sections = isAdmin ? [{ key: "all", items: list }] : [{ key: "todo", items: todo }];

  return (
    <Shell profile={profile} onSignOut={auth.signOut} current="assignments">
      <PageHeader
        trail="Crew tasks"
        title="Assignments"
        sub={
          assignments === null
            ? "Loading…"
            : isAdmin
              ? `${list.length} active`
              : todo.length === 0
                ? "You're all caught up."
                : `${todo.length} to do`
        }
        action={
          isAdmin && (
            <button className="btn btn-primary" onClick={() => setEditing("new")}>
              <Plus size={18} aria-hidden /> New assignment
            </button>
          )
        }
      />

      {error && <p className="text-danger mb-4">{error}</p>}

      {assignments !== null && list.length === 0 && (
        <div className="card p-8 text-center">
          <p className="display text-xl">No assignments yet</p>
          <p className="text-muted mt-1">
            {isAdmin ? "Post the first one and your reps will see it here and on Home." : "When your manager posts one, it shows up here."}
          </p>
        </div>
      )}

      {!isAdmin && assignments !== null && list.length > 0 && todo.length === 0 && (
        <div className="card p-6 text-center mb-4 all-done">
          <Check size={28} className="mx-auto text-ridge" aria-hidden />
          <p className="display text-xl mt-2">All caught up</p>
          <p className="text-muted">Every assignment is checked off.</p>
        </div>
      )}

      {sections.map((sec) => (
        <ul key={sec.key} className="space-y-3">
          {sec.items.map((a) => (
            <AssignmentCard
              key={a.id}
              a={a}
              isAdmin={isAdmin}
              mine={mine.get(a.id)}
              subs={subs.filter((s) => s.assignment_id === a.id)}
              reps={reps}
              onComplete={() => setCompleting(a)}
              onUndo={() => undo(a)}
              onEdit={() => setEditing(a)}
              onDelete={() => remove(a)}
            />
          ))}
        </ul>
      ))}

      {!isAdmin && done.length > 0 && (
        <section className="mt-8">
          <button className="flex items-center gap-2 font-semibold text-muted" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
            <ChevronDown size={18} className={`transition-transform ${showDone ? "" : "-rotate-90"}`} aria-hidden />
            Done ({done.length})
          </button>
          {showDone && (
            <ul className="space-y-3 mt-3">
              {done.map((a) => (
                <AssignmentCard
                  key={a.id}
                  a={a}
                  isAdmin={false}
                  mine={mine.get(a.id)}
                  subs={[]}
                  reps={reps}
                  onComplete={() => setCompleting(a)}
                  onUndo={() => undo(a)}
                  onEdit={() => {}}
                  onDelete={() => {}}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {isAdmin && (
        <AssignmentForm
          key={editing === "new" ? "new" : (editing?.id ?? "none")}
          open={editing !== null}
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}

      <CompleteDialog
        key={completing?.id ?? "none"}
        assignment={completing}
        onClose={() => setCompleting(null)}
        onDone={(s) => {
          setCompleting(null);
          setSubs((list) => [...list.filter((x) => !(x.assignment_id === s.assignment_id && x.user_id === s.user_id)), s]);
        }}
      />
    </Shell>
  );
}

function AssignmentCard({
  a,
  isAdmin,
  mine,
  subs,
  reps,
  onComplete,
  onUndo,
  onEdit,
  onDelete,
}: {
  a: Assignment;
  isAdmin: boolean;
  mine?: Submission;
  subs: Submission[];
  reps: Member[];
  onComplete: () => void;
  onUndo: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const due = dueInfo(a.due_at, !!mine);
  const link = safeUrl(a.link);
  const doneIds = new Set(subs.map((s) => s.user_id));
  const doneReps = reps.filter((r) => doneIds.has(r.id));
  const pct = reps.length ? Math.round((doneReps.length / reps.length) * 100) : 0;
  const asProfile = (m: Member) => ({ id: m.id, full_name: m.full_name, email: "", phone: "", role: m.role, status: m.status, created_at: "" });

  return (
    <li className={`card p-4 sm:p-5 ${mine ? "is-done-card" : ""}`}>
      <div className="flex items-start gap-3">
        {!isAdmin && (
          <button
            className={`check-btn ${mine ? "is-on done-pop" : ""}`}
            onClick={mine ? onUndo : onComplete}
            aria-label={mine ? `Mark "${a.title}" not done` : `Mark "${a.title}" done`}
            title={mine ? "Undo" : "Mark done"}
          >
            {mine && <Check size={18} strokeWidth={3} aria-hidden />}
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h2 className={`font-semibold text-lg leading-snug ${mine ? "line-through decoration-2 decoration-ridge/40 text-muted" : ""}`}>
            {a.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            {due && <span className={`badge badge-${due.tone}`}>{due.text}</span>}
            {mine && <span className="badge badge-ok">Done {shortDate(mine.completed_at)}</span>}
            {link && (
              <a href={link} target="_blank" rel="noopener noreferrer" className="badge badge-muted hover:text-ridge">
                <ExternalLink size={12} aria-hidden /> Open link
              </a>
            )}
          </div>
        </div>
        {isAdmin && (
          <div className="flex shrink-0">
            <button className="icon-btn" onClick={onEdit} aria-label={`Edit ${a.title}`}>
              <Pencil size={17} aria-hidden />
            </button>
            <button className="icon-btn" onClick={onDelete} aria-label={`Delete ${a.title}`}>
              <Trash2 size={17} aria-hidden />
            </button>
          </div>
        )}
      </div>

      {a.details && <p className={`prose-text text-[15px] mt-3 ${isAdmin ? "" : "sm:pl-12"} text-ink/85`}><Linkify text={a.details} /></p>}

      {mine && (mine.note || mine.link) && (
        <p className="text-sm text-muted mt-3 sm:pl-12">
          Your note: <Linkify text={[mine.note, mine.link].filter(Boolean).join(" ")} />
        </p>
      )}

      {!isAdmin && !mine && (
        <div className="mt-4 sm:pl-12">
          <button className="btn btn-secondary" onClick={onComplete}>
            <Check size={18} aria-hidden /> Mark done
          </button>
        </div>
      )}

      {isAdmin && (
        <div className="mt-4 pt-4 border-t border-line">
          <button className="w-full flex items-center gap-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-semibold">
                  {doneReps.length} of {reps.length} done
                </span>
                <ChevronDown size={16} className={`text-muted transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden />
              </div>
              <div className="progress mt-2 !max-w-none">
                <span style={{ width: `${pct}%` }} />
              </div>
            </div>
            <AvatarStack people={doneReps.map(asProfile)} max={5} />
          </button>
          {open && (
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 mt-4">
              {reps.map((r) => {
                const s = subs.find((x) => x.user_id === r.id);
                return (
                  <div key={r.id} className="flex items-start gap-2.5 py-1 text-sm">
                    <Avatar person={asProfile(r)} size={26} hollow={!s} />
                    <div className="min-w-0">
                      <p className={s ? "font-medium" : "text-muted"}>
                        {r.full_name || "No name"} {s ? <span className="text-xs text-muted">· {shortDate(s.completed_at)}</span> : ""}
                      </p>
                      {s && (s.note || s.link) && (
                        <p className="text-xs text-muted prose-text">
                          <Linkify text={[s.note, s.link].filter(Boolean).join(" ")} />
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
              {reps.length === 0 && <p className="text-sm text-muted">No reps yet.</p>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

// ---------- Rep: mark done with optional note ----------
function CompleteDialog({
  assignment,
  onClose,
  onDone,
}: {
  assignment: Assignment | null;
  onClose: () => void;
  onDone: (s: Submission) => void;
}) {
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || !assignment) return;
    setBusy(true);
    const { data, error } = await sb
      .from("assignment_submissions")
      .insert({ assignment_id: assignment.id, note: note.trim(), link: link.trim() })
      .select()
      .single();
    setBusy(false);
    if (error) return setErr("Couldn't save. Try again.");
    try {
      navigator.vibrate?.([10, 50, 16]);
    } catch {
      /* no haptics */
    }
    onDone(data as Submission);
  }

  return (
    <Dialog open={!!assignment} onClose={onClose} title="Mark it done">
      <form onSubmit={submit} className="space-y-4">
        <p className="font-semibold">{assignment?.title}</p>
        <Field label="Note for your manager (optional)">
          <textarea className="field min-h-20" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Did 10 reps on the close. Rebuttal 3 still feels rough." />
        </Field>
        <Field label="Link to your work (optional)" hint="A video, doc, or anything you made.">
          <input className="field" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} maxLength={500} placeholder="https://" />
        </Field>
        {err && <p className="text-danger text-sm">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>
          <Check size={18} aria-hidden /> {busy ? "Saving…" : "Mark done"}
        </button>
      </form>
    </Dialog>
  );
}

// ---------- Admin: create / edit ----------
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function AssignmentForm({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Assignment | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [details, setDetails] = useState(initial?.details ?? "");
  const [link, setLink] = useState(initial?.link ?? "");
  const [due, setDue] = useState(toLocalInput(initial?.due_at ?? null));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const row = {
      title: title.trim(),
      details: details.trim(),
      link: link.trim(),
      due_at: due ? new Date(due).toISOString() : null,
    };
    const { error } = initial ? await sb.from("assignments").update(row).eq("id", initial.id) : await sb.from("assignments").insert(row);
    setBusy(false);
    if (error) return setErr("Couldn't save. Try again.");
    onSaved();
  }

  return (
    <Dialog open={open} onClose={onClose} title={initial ? "Edit assignment" : "New assignment"}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Title">
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required autoFocus placeholder="Role-play 10 rebuttals with a partner" />
        </Field>
        <Field label="Instructions (optional)">
          <textarea className="field min-h-28" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={5000} />
        </Field>
        <Field label="Link (optional)" hint="A video, doc, or form they need.">
          <input className="field" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} maxLength={500} placeholder="https://" />
        </Field>
        <Field label="Due (optional)">
          <input className="field" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        {err && <p className="text-danger text-sm">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy || !title.trim()}>
          {busy ? "Saving…" : initial ? "Save changes" : "Post assignment"}
        </button>
      </form>
    </Dialog>
  );
}
