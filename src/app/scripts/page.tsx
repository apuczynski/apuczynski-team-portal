"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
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

export default function ScriptsPage() {
  const auth = useAuth("user");
  const { user, profile } = auth;
  const isAdmin = profile?.role === "admin";

  const [scripts, setScripts] = useState<Script[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("All");
  const [query, setQuery] = useState("");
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

  const categories = useMemo(() => [...new Set((scripts ?? []).map((s) => s.category))], [scripts]);
  const q = query.trim().toLowerCase();
  const visible = (scripts ?? []).filter(
    (s) => (category === "All" || s.category === category) && (!q || `${s.title} ${s.body} ${s.category}`.toLowerCase().includes(q)),
  );
  const grouped = categories
    .map((c) => ({ category: c, items: visible.filter((s) => s.category === c) }))
    .filter((g) => g.items.length > 0);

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

  return (
    <Shell profile={profile} onSignOut={auth.signOut} current="scripts">
      <PageHeader
        trail="At the door"
        title="Scripts"
        sub={scripts === null ? "Loading…" : "Tap copy, then go knock."}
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
          <label className="search-box">
            <Search size={18} className="text-muted" aria-hidden />
            <input
              type="search"
              placeholder="Search scripts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search scripts"
            />
          </label>
          <div className="chip-row">
            {["All", ...categories].map((c) => (
              <button key={c} className={`chip ${category === c ? "is-active" : ""}`} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {scripts !== null && scripts.length === 0 && (
        <div className="card p-8 text-center">
          <p className="display text-xl">No scripts yet</p>
          <p className="text-muted mt-1">
            {isAdmin
              ? "Add your door approach, rebuttals, and closes. Group them with categories."
              : "Your manager's scripts will show up here."}
          </p>
        </div>
      )}

      {scripts !== null && scripts.length > 0 && visible.length === 0 && (
        <p className="text-muted py-8 text-center">Nothing matches that search.</p>
      )}

      {grouped.map((g) => (
        <section key={g.category} className="mt-6 first:mt-2">
          <h2 className="label-cond text-muted text-sm mb-2">{g.category}</h2>
          <ul className="space-y-3">
            {g.items.map((s) => (
              <ScriptCard key={s.id} s={s} isAdmin={isAdmin} onEdit={() => setEditing(s)} onDelete={() => remove(s)} />
            ))}
          </ul>
        </section>
      ))}

      {isAdmin && (
        <ScriptForm
          key={editing === "new" ? "new" : (editing?.id ?? "none")}
          open={editing !== null}
          initial={editing === "new" ? null : editing}
          categories={categories}
          defaultCategory={category !== "All" ? category : ""}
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

function ScriptCard({ s, isAdmin, onEdit, onDelete }: { s: Script; isAdmin: boolean; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const long = s.body.length > 280 || s.body.split("\n").length > 5;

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

  return (
    <li className="card p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <h3 className="font-semibold text-lg leading-snug flex-1">{s.title}</h3>
        {isAdmin && (
          <>
            <button className="icon-btn" onClick={onEdit} aria-label={`Edit ${s.title}`}>
              <Pencil size={17} aria-hidden />
            </button>
            <button className="icon-btn" onClick={onDelete} aria-label={`Delete ${s.title}`}>
              <Trash2 size={17} aria-hidden />
            </button>
          </>
        )}
      </div>
      {s.body && (
        <div className={`script-body ${long && !open ? "is-clamped" : ""}`}>
          <p className="prose-text text-[15px] text-ink/90">{s.body}</p>
        </div>
      )}
      <div className="flex items-center gap-2 mt-3">
        <button className={`btn !py-2 text-sm ${copied ? "btn-copied" : "btn-quiet border border-line"}`} onClick={copy}>
          {copied ? <Check size={16} strokeWidth={3} aria-hidden /> : <Copy size={16} aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
        {long && (
          <button className="btn btn-quiet !py-2 text-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? "Show less" : "Show all"}
          </button>
        )}
      </div>
    </li>
  );
}

function ScriptForm({
  open,
  initial,
  categories,
  defaultCategory,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Script | null;
  categories: string[];
  defaultCategory: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState(initial?.category ?? defaultCategory);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const row = { category: category.trim() || "General", title: title.trim(), body: body.trim() };
    const { error } = initial ? await sb.from("scripts").update(row).eq("id", initial.id) : await sb.from("scripts").insert(row);
    setBusy(false);
    if (error) return setErr("Couldn't save. Try again.");
    onSaved();
  }

  return (
    <Dialog open={open} onClose={onClose} title={initial ? "Edit script" : "New script"}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Category" hint="Like Openers, Rebuttals, Closes. Pick one or type a new one.">
          <input className="field" list="script-cats" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={40} placeholder="Rebuttals" />
          <datalist id="script-cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Title">
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required placeholder={'"We already have a guy"'} />
        </Field>
        <Field label="Script">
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
