"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CalendarClock, ChevronRight, ClipboardCheck, GraduationCap, Megaphone, Users } from "lucide-react";
import { getSupabase, type Availability } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { activeReps, useMembers } from "@/lib/members";
import type { Assignment, Channel, Lesson, LessonProgress, Message, Module, Submission } from "@/lib/hub";
import { Linkify, dayLabel, dueInfo, timeLabel } from "@/lib/text";
import { Avatar } from "@/components/Avatar";
import { RidgesArt } from "@/components/Brand";
import { CenterMessage, Loading, NotConfigured, Shell } from "@/components/Shell";

type HomeData = {
  availability: Availability | null;
  allAvailability: Availability[];
  assignments: Assignment[];
  submissions: Submission[];
  modules: Module[];
  lessons: Lesson[];
  progress: LessonProgress[];
  announcement: Message | null;
  announcementsChannel: Channel | null;
};

async function fetchHome(userId: string): Promise<HomeData | { error: string }> {
  const sb = getSupabase();
  if (!sb) return { error: "Not connected." };
  const [av, a, s, m, l, p, ch] = await Promise.all([
    sb.from("availability").select("*"),
    sb.from("assignments").select("*").eq("archived", false).order("due_at", { ascending: true, nullsFirst: false }),
    sb.from("assignment_submissions").select("*"),
    sb.from("modules").select("*").order("position").order("created_at"),
    sb.from("lessons").select("*").order("position").order("created_at"),
    sb.from("lesson_progress").select("*"),
    sb.from("channels").select("*").eq("admin_only", true).order("position").limit(1),
  ]);
  const err = a.error || s.error || m.error || l.error || p.error;
  if (err) return { error: err.message };
  const announcementsChannel = ((ch.data as Channel[]) ?? [])[0] ?? null;
  let announcement: Message | null = null;
  if (announcementsChannel) {
    const { data } = await sb
      .from("messages")
      .select("*")
      .eq("channel_id", announcementsChannel.id)
      .order("created_at", { ascending: false })
      .limit(1);
    announcement = ((data as Message[]) ?? [])[0] ?? null;
  }
  const allAvailability = (av.data as Availability[]) ?? [];
  return {
    availability: allAvailability.find((x) => x.user_id === userId) ?? null,
    allAvailability,
    assignments: a.data as Assignment[],
    submissions: s.data as Submission[],
    modules: m.data as Module[],
    lessons: l.data as Lesson[],
    progress: p.data as LessonProgress[],
    announcement,
    announcementsChannel,
  };
}

export default function HomePage() {
  const auth = useAuth("user");
  const { user, profile } = auth;
  const isAdmin = profile?.role === "admin";
  const { members } = useMembers(!!user);
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((d: HomeData | { error: string }) => {
    if ("error" in d) return setError(d.error);
    setData(d);
  }, []);
  useEffect(() => {
    if (user) fetchHome(user.id).then(apply);
  }, [user, apply]);

  if (!auth.configured) return <NotConfigured />;
  if (auth.loading || !user) return <Loading />;
  if (auth.profileError) return <CenterMessage title="Account not ready">{auth.profileError}</CenterMessage>;
  if (profile?.status === "archived")
    return (
      <CenterMessage title="Your account is inactive">
        Talk to your manager if you&apos;re back on the team.
        <button onClick={auth.signOut} className="btn btn-quiet mt-4">
          Log out
        </button>
      </CenterMessage>
    );

  const firstName = (profile?.full_name || "").trim().split(/\s+/)[0];
  const today = new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

  // Derived
  const mySubs = new Set((data?.submissions ?? []).filter((s) => s.user_id === user.id).map((s) => s.assignment_id));
  const open = (data?.assignments ?? []).filter((a) => !mySubs.has(a.id));
  const myLessons = new Set((data?.progress ?? []).filter((p) => p.user_id === user.id).map((p) => p.lesson_id));
  const orderedLessons = (data?.modules ?? []).flatMap((m) => (data?.lessons ?? []).filter((l) => l.module_id === m.id));
  const nextLesson = orderedLessons.find((l) => !myLessons.has(l.id)) ?? null;
  const nextModule = nextLesson ? data?.modules.find((m) => m.id === nextLesson.module_id) : null;
  const lessonPct = orderedLessons.length ? Math.round((orderedLessons.filter((l) => myLessons.has(l.id)).length / orderedLessons.length) * 100) : 0;
  const hours = data?.availability?.slots.length ?? 0;
  const author = data?.announcement ? members.get(data.announcement.user_id) : undefined;

  // Admin pulse
  const reps = activeReps(members);
  const repIds = new Set(reps.map((r) => r.id));
  const repsWithHours = (data?.allAvailability ?? []).filter((a) => repIds.has(a.user_id) && a.slots.length > 0).length;
  const assignmentRate =
    reps.length && data?.assignments.length
      ? Math.round(
          (data.submissions.filter((s) => repIds.has(s.user_id) && data.assignments.some((a) => a.id === s.assignment_id)).length /
            (reps.length * data.assignments.length)) *
            100,
        )
      : null;

  return (
    <Shell profile={profile} onSignOut={auth.signOut} current="home" wide>
      <header className="home-hero ridges grain">
        <RidgesArt position="center 65%" />
        <p className="trail trail-snow">{today}</p>
        <h1 className="display text-[2.4rem] sm:text-6xl mt-3">{firstName ? `Hey ${firstName}.` : "Welcome."}</h1>
        <p className="signature text-white/85 mt-2 text-lg">We move mountains.</p>
      </header>

      {error && <p className="text-danger mb-4">{error}</p>}
      {!data && !error && <p className="text-muted">Loading your day…</p>}

      {data && (
        <div className="home-grid">
          {/* Due soon */}
          <section className="card p-6 home-card">
            <CardHead icon={ClipboardCheck} title={isAdmin ? "Open assignments" : "Due soon"} href="/assignments" />
            {(isAdmin ? data.assignments : open).length === 0 ? (
              <p className="text-muted text-sm">
                {isAdmin ? "Nothing posted. Give the team something to do." : "Nothing due. You're caught up."}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {(isAdmin ? data.assignments : open).slice(0, 4).map((a) => {
                  const due = dueInfo(a.due_at);
                  const doneCount = data.submissions.filter((s) => s.assignment_id === a.id && repIds.has(s.user_id)).length;
                  return (
                    <li key={a.id}>
                      <Link href="/assignments" className="home-row">
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold truncate">{a.title}</span>
                          {isAdmin && (
                            <span className="text-xs text-muted">
                              {doneCount} of {reps.length} done
                            </span>
                          )}
                        </span>
                        {due && <span className={`badge badge-${due.tone} shrink-0`}>{due.text}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Keep learning */}
          <section className="card p-6 home-card">
            <CardHead icon={GraduationCap} title="Keep learning" href="/classroom" />
            {orderedLessons.length === 0 ? (
              <p className="text-muted text-sm">{isAdmin ? "No lessons yet. Add a module in Classroom." : "No lessons posted yet."}</p>
            ) : nextLesson ? (
              <Link href="/classroom" className="block group">
                <p className="text-xs text-muted">{nextModule?.title}</p>
                <p className="font-semibold text-lg leading-snug group-hover:text-ridge">{nextLesson.title}</p>
                <div className="progress !max-w-none mt-3">
                  <span style={{ width: `${lessonPct}%` }} />
                </div>
                <p className="text-xs text-muted mt-1.5">{lessonPct}% of all lessons done</p>
              </Link>
            ) : (
              <p className="font-semibold">You&apos;ve finished every lesson. Nice.</p>
            )}
          </section>

          {/* Announcement */}
          <section className="card p-6 home-card home-wide">
            <CardHead icon={Megaphone} title={data.announcementsChannel ? `#${data.announcementsChannel.name}` : "Announcements"} href="/chat" linkText="Open chat" />
            {data.announcement ? (
              <div className="flex gap-3">
                <Avatar person={{ id: data.announcement.user_id, full_name: author?.full_name ?? "", email: "" }} size={38} />
                <div className="min-w-0">
                  <p className="text-sm">
                    <span className="font-semibold">{author?.full_name || "Someone"}</span>{" "}
                    <span className="text-muted text-xs">
                      {dayLabel(data.announcement.created_at)} at {timeLabel(data.announcement.created_at)}
                    </span>
                  </p>
                  <p className="prose-text mt-1 line-clamp-4">
                    <Linkify text={data.announcement.body} />
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-muted text-sm">{isAdmin ? "Post your first announcement in Chat." : "No announcements yet."}</p>
            )}
          </section>

          {/* Training calls */}
          <section className={`card p-5 home-card ${hours === 0 && !isAdmin ? "home-nudge" : ""}`}>
            <CardHead icon={CalendarClock} title="Training calls" href="/portal" linkText={hours ? "Edit hours" : undefined} />
            {hours > 0 ? (
              <p>
                <span className="display text-4xl">{hours}</span>{" "}
                <span className="font-mono text-xs tracking-[0.12em] uppercase text-muted">hrs / week set</span>
              </p>
            ) : (
              <>
                <p className="font-semibold">You haven&apos;t set your hours yet.</p>
                <Link href="/portal" className="btn btn-primary mt-4">
                  Set my hours
                </Link>
              </>
            )}
          </section>

          {/* Admin pulse */}
          {isAdmin && (
            <section className="card p-6 home-card">
              <CardHead icon={Users} title="Team pulse" href="/admin" linkText="Team" />
              <dl className="pulse">
                <div>
                  <dt>Active reps</dt>
                  <dd>{reps.length}</dd>
                </div>
                <div>
                  <dt>Set their hours</dt>
                  <dd>
                    {repsWithHours}
                    <span>/{reps.length}</span>
                  </dd>
                </div>
                <div>
                  <dt>Assignments done</dt>
                  <dd>{assignmentRate === null ? "–" : `${assignmentRate}%`}</dd>
                </div>
              </dl>
            </section>
          )}
        </div>
      )}
    </Shell>
  );
}

function CardHead({
  icon: Icon,
  title,
  href,
  linkText = "View all",
}: {
  icon: typeof Users;
  title: string;
  href: string;
  linkText?: string;
}) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <span className="home-icon">
        <Icon size={17} aria-hidden />
      </span>
      <h2 className="caps flex-1">{title}</h2>
      <Link href={href} className="font-mono text-[0.68rem] tracking-[0.12em] uppercase text-ridge inline-flex items-center hover:text-ridge-deep">
        {linkText} <ChevronRight size={16} aria-hidden />
      </Link>
    </div>
  );
}
