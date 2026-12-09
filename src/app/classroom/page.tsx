"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, ExternalLink, Pencil, PlayCircle, Plus, Trash2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { activeReps, useMembers } from "@/lib/members";
import type { Lesson, LessonProgress, Module } from "@/lib/hub";
import { Linkify, embedUrl, safeUrl } from "@/lib/text";
import { Dialog } from "@/components/Dialog";
import { RidgesArt } from "@/components/Brand";
import { Field } from "@/components/AuthLayout";
import { CenterMessage, Loading, NotConfigured, PageHeader, Shell } from "@/components/Shell";

// Different crops of the ridges art so each module cover feels like its own peak.
const COVER_CROPS = ["20% 62%", "55% 58%", "85% 66%", "38% 70%"];

type Data = { modules: Module[]; lessons: Lesson[]; progress: LessonProgress[] } | { error: string };

async function fetchData(): Promise<Data> {
  const sb = getSupabase();
  if (!sb) return { error: "Not connected." };
  const [m, l, p] = await Promise.all([
    sb.from("modules").select("*").order("position").order("created_at"),
    sb.from("lessons").select("*").order("position").order("created_at"),
    sb.from("lesson_progress").select("*"),
  ]);
  const err = m.error || l.error || p.error;
  if (err) return { error: err.message };
  return { modules: m.data as Module[], lessons: l.data as Lesson[], progress: p.data as LessonProgress[] };
}

export default function ClassroomPage() {
  const auth = useAuth("user");
  const { user, profile } = auth;
  const isAdmin = profile?.role === "admin";
  const { members } = useMembers(!!user && isAdmin);

  const [modules, setModules] = useState<Module[] | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openModule, setOpenModule] = useState<string | null>(null);
  const [openLesson, setOpenLesson] = useState<string | null>(null);
  const [editModule, setEditModule] = useState<Module | "new" | null>(null);
  const [editLesson, setEditLesson] = useState<Lesson | "new" | null>(null);
  const [celebrate, setCelebrate] = useState<string | null>(null);

  const apply = useCallback((d: Data) => {
    if ("error" in d) return setError(d.error);
    setError(null);
    setModules(d.modules);
    setLessons(d.lessons);
    setProgress(d.progress);
  }, []);
  const reload = useCallback(() => fetchData().then(apply), [apply]);
  useEffect(() => {
    if (user) fetchData().then(apply);
  }, [user, apply]);

  const myDone = useMemo(
    () => new Set(progress.filter((p) => p.user_id === user?.id).map((p) => p.lesson_id)),
    [progress, user?.id],
  );
  const lessonsOf = useCallback((moduleId: string) => lessons.filter((l) => l.module_id === moduleId), [lessons]);
  const repCount = activeReps(members).length;
  const repIds = useMemo(() => new Set(activeReps(members).map((m) => m.id)), [members]);

  const mod = modules?.find((m) => m.id === openModule) ?? null;
  const modLessons = mod ? lessonsOf(mod.id) : [];
  const lesson = modLessons.find((l) => l.id === openLesson) ?? null;

  function openModuleView(m: Module) {
    const ls = lessonsOf(m.id);
    setOpenModule(m.id);
    // Desktop starts on the first lesson you haven't finished.
    const next = ls.find((l) => !myDone.has(l.id)) ?? ls[0];
    setOpenLesson(window.matchMedia("(min-width: 1024px)").matches ? (next?.id ?? null) : null);
    setCelebrate(null);
    window.scrollTo({ top: 0 });
  }

  async function toggleDone(l: Lesson) {
    const sb = getSupabase();
    if (!sb || !user) return;
    if (myDone.has(l.id)) {
      const { error } = await sb.from("lesson_progress").delete().eq("lesson_id", l.id).eq("user_id", user.id);
      if (error) return setError("Couldn't update that.");
      setProgress((p) => p.filter((x) => !(x.lesson_id === l.id && x.user_id === user.id)));
      setCelebrate(null);
      return;
    }
    const { data, error } = await sb.from("lesson_progress").insert({ lesson_id: l.id }).select().single();
    if (error) return setError("Couldn't save your progress.");
    const nextProgress = [...progress, data as LessonProgress];
    setProgress(nextProgress);
    try {
      navigator.vibrate?.(12);
    } catch {
      /* no haptics */
    }
    const ls = lessonsOf(l.module_id);
    const doneNow = new Set(nextProgress.filter((p) => p.user_id === user.id).map((p) => p.lesson_id));
    if (ls.every((x) => doneNow.has(x.id))) setCelebrate(l.module_id);
  }

  async function moveLesson(l: Lesson, dir: -1 | 1) {
    const sb = getSupabase();
    const i = modLessons.findIndex((x) => x.id === l.id);
    const other = modLessons[i + dir];
    if (!sb || !other) return;
    // Re-number the whole module so positions are always clean.
    const order = [...modLessons];
    order[i] = other;
    order[i + dir] = l;
    await Promise.all(order.map((x, idx) => (x.position === idx ? null : sb.from("lessons").update({ position: idx }).eq("id", x.id))));
    reload();
  }

  async function deleteModule(m: Module) {
    const sb = getSupabase();
    if (!sb || !window.confirm(`Delete "${m.title}" and all its lessons?`)) return;
    const { error } = await sb.from("modules").delete().eq("id", m.id);
    if (error) return setError("Couldn't delete it.");
    setOpenModule(null);
    reload();
  }

  async function deleteLesson(l: Lesson) {
    const sb = getSupabase();
    if (!sb || !window.confirm(`Delete the lesson "${l.title}"?`)) return;
    const { error } = await sb.from("lessons").delete().eq("id", l.id);
    if (error) return setError("Couldn't delete it.");
    setOpenLesson(null);
    reload();
  }

  if (!auth.configured) return <NotConfigured />;
  if (auth.loading || !user) return <Loading />;
  if (auth.profileError) return <CenterMessage title="Account not ready">{auth.profileError}</CenterMessage>;

  return (
    <Shell profile={profile} onSignOut={auth.signOut} current="classroom" wide>
      {error && <p className="text-danger mb-4">{error}</p>}

      {!mod ? (
        <>
          <PageHeader
            trail="Base camp training"
            title="Classroom"
            sub={modules === null ? "Loading…" : "Watch the lessons, then mark them complete."}
            action={
              isAdmin && (
                <button className="btn btn-primary" onClick={() => setEditModule("new")}>
                  <Plus size={18} aria-hidden /> New module
                </button>
              )
            }
          />
          {modules !== null && modules.length === 0 && (
            <div className="card p-8 text-center">
              <p className="display text-xl">No modules yet</p>
              <p className="text-muted mt-1">
                {isAdmin ? "Make a module (like \"Door basics\"), then add video lessons to it." : "Training content will show up here."}
              </p>
            </div>
          )}
          <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {(modules ?? []).map((m, idx) => {
              const ls = lessonsOf(m.id);
              const done = ls.filter((l) => myDone.has(l.id)).length;
              const pct = ls.length ? Math.round((done / ls.length) * 100) : 0;
              return (
                <li key={m.id}>
                  <button className="module-card" onClick={() => openModuleView(m)}>
                    <div className="module-cover ridges grain">
                      <RidgesArt position={COVER_CROPS[idx % COVER_CROPS.length]} />
                      <span className="trail trail-snow">El. {String(idx + 1).padStart(2, "0")}</span>
                      {pct === 100 && ls.length > 0 && (
                        <span className="module-done">
                          <Check size={12} strokeWidth={3} aria-hidden /> Summit
                        </span>
                      )}
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <h2 className="display text-lg leading-tight">{m.title}</h2>
                      {m.description && <p className="text-sm text-muted mt-1 line-clamp-2">{m.description}</p>}
                      <div className="mt-auto pt-4">
                        <div className="flex justify-between font-mono text-[0.68rem] tracking-[0.1em] uppercase text-muted mb-2">
                          <span>
                            {ls.length} {ls.length === 1 ? "lesson" : "lessons"}
                          </span>
                          <span className="font-semibold text-ink">{pct}%</span>
                        </div>
                        <div className="progress !max-w-none">
                          <span style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <button className="btn btn-quiet !px-2 !py-1.5 text-sm" onClick={() => (lesson && window.innerWidth < 1024 ? setOpenLesson(null) : setOpenModule(null))}>
              <ChevronLeft size={18} aria-hidden /> {lesson && typeof window !== "undefined" && window.innerWidth < 1024 ? mod.title : "All modules"}
            </button>
            {isAdmin && (
              <div className="ml-auto flex gap-1">
                <button className="icon-btn" onClick={() => setEditModule(mod)} aria-label="Edit module" title="Edit module">
                  <Pencil size={17} aria-hidden />
                </button>
                <button className="icon-btn" onClick={() => deleteModule(mod)} aria-label="Delete module" title="Delete module">
                  <Trash2 size={17} aria-hidden />
                </button>
              </div>
            )}
          </div>

          <div className="classroom">
            <aside className={`lesson-list card ${lesson ? "hidden lg:block" : ""}`}>
              <div className="p-4 border-b border-line">
                <h1 className="display text-xl">{mod.title}</h1>
                {mod.description && <p className="text-sm text-muted mt-1">{mod.description}</p>}
                <div className="progress !max-w-none mt-3">
                  <span style={{ width: `${modLessons.length ? (modLessons.filter((l) => myDone.has(l.id)).length / modLessons.length) * 100 : 0}%` }} />
                </div>
                <p className="text-xs text-muted mt-1.5">
                  {modLessons.filter((l) => myDone.has(l.id)).length} of {modLessons.length} complete
                </p>
              </div>
              <ol className="p-2">
                {modLessons.map((l, i) => (
                  <li key={l.id} className="flex items-center gap-1">
                    <button className={`lesson-link ${l.id === openLesson ? "is-active" : ""}`} onClick={() => setOpenLesson(l.id)}>
                      <span className={`lesson-check ${myDone.has(l.id) ? "is-on" : ""}`}>
                        {myDone.has(l.id) ? <Check size={13} strokeWidth={3} aria-hidden /> : i + 1}
                      </span>
                      <span className="flex-1 text-left">{l.title}</span>
                      {embedUrl(l.video_url) && <PlayCircle size={16} className="text-muted shrink-0" aria-label="Video" />}
                    </button>
                    {isAdmin && (
                      <span className="flex flex-col">
                        <button className="icon-btn !w-6 !h-5" onClick={() => moveLesson(l, -1)} disabled={i === 0} aria-label="Move up">
                          <ArrowUp size={13} aria-hidden />
                        </button>
                        <button className="icon-btn !w-6 !h-5" onClick={() => moveLesson(l, 1)} disabled={i === modLessons.length - 1} aria-label="Move down">
                          <ArrowDown size={13} aria-hidden />
                        </button>
                      </span>
                    )}
                  </li>
                ))}
                {modLessons.length === 0 && <li className="text-sm text-muted p-3">No lessons yet.</li>}
              </ol>
              {isAdmin && (
                <div className="p-3 pt-0">
                  <button className="btn btn-quiet border border-line w-full !py-2 text-sm" onClick={() => setEditLesson("new")}>
                    <Plus size={16} aria-hidden /> Add lesson
                  </button>
                </div>
              )}
            </aside>

            <section className={`min-w-0 ${lesson ? "" : "hidden lg:block"}`}>
              {celebrate === mod.id && (
                <div className="celebrate card p-6 mb-4">
                  <p className="trail mb-2">Summit</p>
                  <p className="display text-xl">Module complete.</p>
                  <p className="text-muted">You finished every lesson in {mod.title}.</p>
                </div>
              )}
              {lesson ? (
                <LessonView
                  lesson={lesson}
                  done={myDone.has(lesson.id)}
                  isAdmin={isAdmin}
                  finishedCount={progress.filter((p) => p.lesson_id === lesson.id && repIds.has(p.user_id)).length}
                  repCount={repCount}
                  next={modLessons[modLessons.findIndex((l) => l.id === lesson.id) + 1] ?? null}
                  onToggle={() => toggleDone(lesson)}
                  onNext={(id) => {
                    setOpenLesson(id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onEdit={() => setEditLesson(lesson)}
                  onDelete={() => deleteLesson(lesson)}
                />
              ) : (
                <div className="card p-10 text-center text-muted">Pick a lesson to start.</div>
              )}
            </section>
          </div>
        </>
      )}

      {isAdmin && (
        <>
          <ModuleForm
            key={editModule === "new" ? "new" : (editModule?.id ?? "none")}
            open={editModule !== null}
            initial={editModule === "new" ? null : editModule}
            nextPosition={modules?.length ?? 0}
            onClose={() => setEditModule(null)}
            onSaved={() => {
              setEditModule(null);
              reload();
            }}
          />
          {mod && (
            <LessonForm
              key={editLesson === "new" ? "new" : (editLesson?.id ?? "none")}
              open={editLesson !== null}
              initial={editLesson === "new" ? null : editLesson}
              moduleId={mod.id}
              nextPosition={modLessons.length}
              onClose={() => setEditLesson(null)}
              onSaved={(id) => {
                setEditLesson(null);
                reload().then(() => setOpenLesson(id));
              }}
            />
          )}
        </>
      )}
    </Shell>
  );
}

function LessonView({
  lesson,
  done,
  isAdmin,
  finishedCount,
  repCount,
  next,
  onToggle,
  onNext,
  onEdit,
  onDelete,
}: {
  lesson: Lesson;
  done: boolean;
  isAdmin: boolean;
  finishedCount: number;
  repCount: number;
  next: Lesson | null;
  onToggle: () => void;
  onNext: (id: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const embed = embedUrl(lesson.video_url);
  const link = !embed ? safeUrl(lesson.video_url) : null;
  return (
    <article className="card overflow-hidden fade-up" key={lesson.id}>
      {embed && (
        <div className="video-frame">
          <iframe
            src={embed}
            title={lesson.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            loading="lazy"
          />
        </div>
      )}
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <h2 className="display text-2xl flex-1">{lesson.title}</h2>
          {isAdmin && (
            <div className="flex shrink-0">
              <button className="icon-btn" onClick={onEdit} aria-label="Edit lesson">
                <Pencil size={17} aria-hidden />
              </button>
              <button className="icon-btn" onClick={onDelete} aria-label="Delete lesson">
                <Trash2 size={17} aria-hidden />
              </button>
            </div>
          )}
        </div>
        {isAdmin && (
          <p className="text-sm text-muted mt-1">
            {finishedCount} of {repCount} reps finished this
          </p>
        )}
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn-quiet border border-line mt-4 !py-2">
            <ExternalLink size={16} aria-hidden /> Open the material
          </a>
        )}
        {lesson.body && (
          <p className="prose-text mt-4 text-[15px] text-ink/90">
            <Linkify text={lesson.body} />
          </p>
        )}
        <div className="flex flex-wrap gap-3 mt-6 pt-5 border-t border-line">
          <button className={`btn ${done ? "btn-quiet border border-line" : "btn-primary"}`} onClick={onToggle}>
            {done ? (
              <>
                <span className="lesson-check is-on done-pop !w-5 !h-5">
                  <Check size={12} strokeWidth={3} aria-hidden />
                </span>
                Completed
              </>
            ) : (
              <>
                <Check size={18} aria-hidden /> Mark complete
              </>
            )}
          </button>
          {next && (
            <button className="btn btn-quiet border border-line ml-auto" onClick={() => onNext(next.id)}>
              Next: <span className="truncate max-w-[12rem]">{next.title}</span> <ChevronRight size={18} aria-hidden />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ModuleForm({
  open,
  initial,
  nextPosition,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Module | null;
  nextPosition: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const row = { title: title.trim(), description: description.trim() };
    const { error } = initial
      ? await sb.from("modules").update(row).eq("id", initial.id)
      : await sb.from("modules").insert({ ...row, position: nextPosition });
    setBusy(false);
    if (error) return setErr("Couldn't save. Try again.");
    onSaved();
  }

  return (
    <Dialog open={open} onClose={onClose} title={initial ? "Edit module" : "New module"}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Title">
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required autoFocus placeholder="Door basics" />
        </Field>
        <Field label="Description (optional)">
          <textarea className="field min-h-20" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} placeholder="Everything for your first week on the doors." />
        </Field>
        {err && <p className="text-danger text-sm">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy || !title.trim()}>
          {busy ? "Saving…" : initial ? "Save changes" : "Create module"}
        </button>
      </form>
    </Dialog>
  );
}

function LessonForm({
  open,
  initial,
  moduleId,
  nextPosition,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Lesson | null;
  moduleId: string;
  nextPosition: number;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [videoUrl, setVideoUrl] = useState(initial?.video_url ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const willEmbed = !!embedUrl(videoUrl);
  const isLink = !willEmbed && !!safeUrl(videoUrl);

  async function save(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const row = { title: title.trim(), video_url: videoUrl.trim(), body: body.trim() };
    const res = initial
      ? await sb.from("lessons").update(row).eq("id", initial.id).select().single()
      : await sb.from("lessons").insert({ ...row, module_id: moduleId, position: nextPosition }).select().single();
    setBusy(false);
    if (res.error) return setErr("Couldn't save. Try again.");
    onSaved((res.data as Lesson).id);
  }

  return (
    <Dialog open={open} onClose={onClose} title={initial ? "Edit lesson" : "Add lesson"}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Title">
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required autoFocus placeholder="The 10-second opener" />
        </Field>
        <Field
          label="Video or link (optional)"
          hint={
            willEmbed
              ? "This video will play right in the lesson."
              : isLink
                ? "This will show as a link button (works for docs, PDFs, anything)."
                : "Paste a YouTube, Loom, Vimeo, or Google Drive link."
          }
        >
          <input className="field" type="url" inputMode="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} maxLength={500} placeholder="https://youtu.be/…" />
        </Field>
        <Field label="Notes (optional)">
          <textarea className="field min-h-32" value={body} onChange={(e) => setBody(e.target.value)} maxLength={20000} placeholder="Key points, what to practice, homework…" />
        </Field>
        {err && <p className="text-danger text-sm">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy || !title.trim()}>
          {busy ? "Saving…" : initial ? "Save changes" : "Add lesson"}
        </button>
      </form>
    </Dialog>
  );
}
