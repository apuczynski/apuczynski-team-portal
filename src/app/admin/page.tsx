"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabase, type Availability, type Profile } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import {
  GRID_END_HOUR,
  GRID_START_HOUR,
  convertSlots,
  formatSlot,
  guessTimezone,
  hourOf,
  timezoneOptions,
  tzLabel,
} from "@/lib/schedule";
import { TeamChart } from "@/components/TeamChart";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { BottomSheet } from "@/components/BottomSheet";
import { CenterMessage, Loading, NotConfigured, Shell } from "@/components/Shell";

export default function AdminPage() {
  const auth = useAuth("admin");
  const { profile } = auth;

  const [members, setMembers] = useState<Profile[] | null>(null);
  const [avail, setAvail] = useState<Map<string, Availability>>(new Map());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewTz, setViewTz] = useState(guessTimezone);
  const [focusRep, setFocusRep] = useState<string>("all");
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  // The phone sheet keeps showing the last hour while it slides closed.
  const [sheetSlot, setSheetSlot] = useState<number | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const selectSlot = useCallback((slot: number | null) => {
    setSelectedSlot(slot);
    if (slot !== null) setSheetSlot(slot);
  }, []);
  const closeSlot = useCallback(() => setSelectedSlot(null), []);

  const applyTeam = useCallback((res: TeamResult) => {
    if ("error" in res) return setLoadError(res.error);
    setLoadError(null);
    setMembers(res.members);
    setAvail(new Map(res.availability.map((r) => [r.user_id, r])));
  }, []);
  const load = useCallback(() => fetchTeam().then(applyTeam), [applyTeam]);

  useEffect(() => {
    if (profile?.role === "admin") fetchTeam().then(applyTeam);
  }, [profile, applyTeam]);

  // ---------- Derived data ----------
  const activeReps = useMemo(
    () => (members ?? []).filter((m) => m.role === "rep" && m.status === "active"),
    [members],
  );

  const slotsInView = useMemo(() => {
    const out = new Map<string, number[]>();
    for (const m of members ?? []) {
      const a = avail.get(m.id);
      out.set(m.id, a ? convertSlots(a.slots, a.timezone, viewTz) : []);
    }
    return out;
  }, [members, avail, viewTz]);

  const chartPeople = focusRep === "all" ? activeReps : activeReps.filter((m) => m.id === focusRep);

  const freeBySlot = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const m of chartPeople) {
      for (const s of slotsInView.get(m.id) ?? []) {
        if (!map.has(s)) map.set(s, []);
        map.get(s)!.push(m.id);
      }
    }
    return map;
  }, [chartPeople, slotsInView]);

  // Widen the chart if someone's hours fall outside 7am–11pm in this timezone.
  const [startHour, endHour] = useMemo(() => {
    let lo = GRID_START_HOUR;
    let hi = GRID_END_HOUR;
    freeBySlot.forEach((_, s) => {
      lo = Math.min(lo, hourOf(s));
      hi = Math.max(hi, hourOf(s) + 1);
    });
    return [lo, hi];
  }, [freeBySlot]);

  const bestTimes = useMemo(
    () =>
      [...freeBySlot.entries()]
        .sort((a, b) => b[1].length - a[1].length || a[0] - b[0])
        .slice(0, 5),
    [freeBySlot],
  );

  const byId = useMemo(() => new Map((members ?? []).map((m) => [m.id, m])), [members]);
  const filledCount = activeReps.filter((m) => (avail.get(m.id)?.slots.length ?? 0) > 0).length;

  // ---------- Actions ----------
  async function updateMember(m: Profile, change: { new_role?: "rep" | "admin"; new_status?: "active" | "archived" }) {
    const sb = getSupabase();
    if (!sb) return;
    const what =
      change.new_role === "admin"
        ? `Make ${m.full_name || m.email} an admin? They'll see everyone's info.`
        : change.new_role === "rep"
          ? `Remove admin access for ${m.full_name || m.email}?`
          : change.new_status === "archived"
            ? `Archive ${m.full_name || m.email}? They'll drop off the chart and can't use the portal.`
            : `Restore ${m.full_name || m.email}?`;
    if (!window.confirm(what)) return;
    const { error } = await sb.rpc("admin_update_member", {
      target: m.id,
      new_role: change.new_role ?? null,
      new_status: change.new_status ?? null,
    });
    if (error) return window.alert(error.message);
    load();
  }

  function showRep(id: string) {
    setFocusRep(id);
    setSelectedSlot(null);
    chartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- Render ----------
  if (!auth.configured) return <NotConfigured />;
  if (auth.loading || !profile || profile.role !== "admin") {
    if (auth.profileError) return <CenterMessage title="Account not ready">{auth.profileError}</CenterMessage>;
    return <Loading />;
  }

  const focused = focusRep !== "all" ? byId.get(focusRep) : null;

  return (
    <Shell profile={profile} onSignOut={auth.signOut} current="admin" wide>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="mr-auto">
          <p className="trail mb-3">The crew</p>
          <h1 className="display display-page">Team availability</h1>
        </div>
        <label className="block">
          <span className="block text-sm font-semibold mb-1.5">Show times in</span>
          <select className="field !w-auto !py-2" value={viewTz} onChange={(e) => setViewTz(e.target.value)}>
            {timezoneOptions(viewTz).map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn-quiet border border-line !py-2" onClick={load}>
          Refresh
        </button>
      </div>

      {loadError && <p className="text-danger mt-6">Couldn&apos;t load the team: {loadError}</p>}
      {!members && !loadError && <p className="text-muted mt-8">Loading team…</p>}

      {members && activeReps.length > 0 && (
        <TeamStrip
          reps={activeReps}
          avail={avail}
          filledCount={filledCount}
          focusId={focusRep}
          onPick={(id) => {
            setSelectedSlot(null);
            setFocusRep(id === focusRep ? "all" : id);
          }}
        />
      )}

      {members && (
        <>
          <div ref={chartRef} className="grid lg:grid-cols-[minmax(0,1fr)_20rem] gap-6 mt-6 scroll-mt-4">
            {/* Chart */}
            <section className="card p-2 sm:p-4">
              <div className="flex flex-wrap items-center gap-2 px-1 pb-3">
                <label className="text-sm font-semibold" htmlFor="focus">
                  Showing
                </label>
                <select
                  id="focus"
                  className="field !w-auto !py-1.5 !text-sm"
                  value={focusRep}
                  onChange={(e) => {
                    setFocusRep(e.target.value);
                    setSelectedSlot(null);
                  }}
                >
                  <option value="all">Everyone</option>
                  {activeReps.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name || m.email}
                    </option>
                  ))}
                </select>
                {focused && (
                  <span className="text-sm text-muted">
                    their hours, shown in {tzLabel(viewTz)} time
                  </span>
                )}
              </div>
              {activeReps.length === 0 ? (
                <EmptyTeam />
              ) : (
                <TeamChart
                  freeBySlot={freeBySlot}
                  total={chartPeople.length}
                  startHour={startHour}
                  endHour={endHour}
                  selectedSlot={selectedSlot}
                  onSelect={selectSlot}
                  singleRep={!!focused}
                />
              )}
            </section>

            {/* Side panel (desktop). On phones, hour details open in a bottom sheet instead. */}
            <aside>
              {selectedSlot !== null && (
                <div className="hidden lg:block panel-in" key={selectedSlot}>
                  <SlotDetail
                    slot={selectedSlot}
                    tz={viewTz}
                    freeIds={freeBySlot.get(selectedSlot) ?? []}
                    people={chartPeople}
                    slotsInView={slotsInView}
                    onClose={closeSlot}
                  />
                </div>
              )}
              <div className={selectedSlot !== null ? "lg:hidden" : ""}>
                {focused ? (
                  <RepPanel
                    rep={focused}
                    availability={avail.get(focused.id)}
                    hoursInView={slotsInView.get(focused.id)?.length ?? 0}
                    onBack={() => setFocusRep("all")}
                  />
                ) : (
                  <BestTimes
                    bestTimes={bestTimes}
                    total={chartPeople.length}
                    byId={byId}
                    tz={viewTz}
                    onPick={selectSlot}
                  />
                )}
              </div>
            </aside>
          </div>

          <BottomSheet open={selectedSlot !== null} onClose={closeSlot} label="Who's free">
            {sheetSlot !== null && (
              <SlotDetail
                slot={sheetSlot}
                tz={viewTz}
                freeIds={freeBySlot.get(sheetSlot) ?? []}
                people={chartPeople}
                slotsInView={slotsInView}
                onClose={closeSlot}
              />
            )}
          </BottomSheet>

          <Roster
            members={members}
            avail={avail}
            meId={profile.id}
            onShow={showRep}
            onUpdate={updateMember}
          />
        </>
      )}
    </Shell>
  );
}

type TeamResult = { members: Profile[]; availability: Availability[] } | { error: string };

async function fetchTeam(): Promise<TeamResult> {
  const sb = getSupabase();
  if (!sb) return { error: "Not connected to Supabase." };
  const [p, a] = await Promise.all([
    sb.from("profiles").select("*").order("full_name"),
    sb.from("availability").select("*"),
  ]);
  if (p.error || a.error) return { error: (p.error || a.error)!.message };
  return { members: p.data as Profile[], availability: a.data as Availability[] };
}

// ---------- Who has set their hours ----------
function TeamStrip({
  reps,
  avail,
  filledCount,
  focusId,
  onPick,
}: {
  reps: Profile[];
  avail: Map<string, Availability>;
  filledCount: number;
  focusId: string;
  onPick: (id: string) => void;
}) {
  const pct = reps.length ? Math.round((filledCount / reps.length) * 100) : 0;
  const sorted = [...reps].sort((a, b) => {
    const ha = avail.get(a.id)?.slots.length ?? 0;
    const hb = avail.get(b.id)?.slots.length ?? 0;
    return (hb > 0 ? 1 : 0) - (ha > 0 ? 1 : 0) || a.full_name.localeCompare(b.full_name);
  });
  return (
    <section className="mt-5">
      <div className="flex items-baseline gap-3">
        <p className="text-sm">
          <span className="font-semibold">
            {filledCount} of {reps.length}
          </span>{" "}
          <span className="text-muted">
            {filledCount === reps.length ? "reps have set their hours. Everyone's in." : "reps have set their hours"}
          </span>
        </p>
      </div>
      <div className="progress mt-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <ul className="team-strip mt-3">
        {sorted.map((m) => {
          const hours = avail.get(m.id)?.slots.length ?? 0;
          const active = focusId === m.id;
          return (
            <li key={m.id}>
              <button
                className={`team-chip ${active ? "is-active" : ""}`}
                onClick={() => onPick(m.id)}
                aria-pressed={active}
                aria-label={`${m.full_name || m.email}: ${hours ? `${hours} hours a week` : "hasn't set hours"}`}
              >
                <span className="relative">
                  <Avatar person={m} size={42} hollow={hours === 0} />
                  {hours > 0 && <span className="chip-badge">{hours}</span>}
                </span>
                <span className="chip-name">{(m.full_name || m.email).split(/\s+/)[0]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- Best times ----------
function BestTimes({
  bestTimes,
  total,
  byId,
  tz,
  onPick,
}: {
  bestTimes: [number, string[]][];
  total: number;
  byId: Map<string, Profile>;
  tz: string;
  onPick: (slot: number) => void;
}) {
  return (
    <div>
      <h2 className="display text-xl">Best times</h2>
      <p className="text-sm text-muted mt-1 mb-4">
        When the most reps are free ({tzLabel(tz)} time). Tap one, or any hour on the chart, to see who.
      </p>
      {bestTimes.length === 0 ? (
        <p className="text-sm text-muted">Nobody has set their hours yet.</p>
      ) : (
        <ol className="space-y-2">
          {bestTimes.map(([slot, ids], i) => {
            const people = ids.map((id) => byId.get(id)).filter(Boolean) as Profile[];
            return (
              <li key={slot}>
                <button className={`best-row ${i === 0 ? "is-top" : ""}`} onClick={() => onPick(slot)}>
                  <span className="min-w-0">
                    <span className="block font-semibold">{formatSlot(slot)}</span>
                    <span className="block text-xs text-muted mt-0.5 tabular-nums">
                      {ids.length} of {total} free
                    </span>
                  </span>
                  <AvatarStack people={people} />
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function EmptyTeam() {
  return (
    <div className="px-4 py-12 text-center">
      <p className="display text-xl">No reps yet</p>
      <p className="text-muted mt-2 max-w-sm mx-auto">
        Send your guys the link to this site. Once they create a login and set their hours, they show up here.
      </p>
    </div>
  );
}

// ---------- Who's free at one hour ----------
function SlotDetail({
  slot,
  tz,
  freeIds,
  people,
  slotsInView,
  onClose,
}: {
  slot: number;
  tz: string;
  freeIds: string[];
  people: Profile[];
  slotsInView: Map<string, number[]>;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const free = people.filter((p) => freeIds.includes(p.id));
  const notFree = people.filter((p) => !freeIds.includes(p.id));
  const phones = free.map((p) => p.phone).filter(Boolean);

  async function copyNumbers() {
    try {
      await navigator.clipboard.writeText(phones.join(", "));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy these numbers:", phones.join(", "));
    }
  }

  return (
    <div>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <h2 className="display text-xl">{formatSlot(slot, true)}</h2>
          <p className="text-sm text-muted mt-1">
            {tzLabel(tz)} time.{" "}
            <span className="font-semibold text-ink">
              {free.length} of {people.length}
            </span>{" "}
            free.
          </p>
        </div>
        <button className="btn btn-quiet !px-2.5 !py-1.5 text-sm" onClick={onClose}>
          Close
        </button>
      </div>

      {phones.length > 0 && (
        <button className="btn btn-primary w-full mt-4 !py-2.5 text-sm" onClick={copyNumbers}>
          {copied ? "Copied" : `Copy ${phones.length === 1 ? "their number" : `all ${phones.length} numbers`}`}
        </button>
      )}

      <h3 className="label-cond text-sm text-muted mt-5 mb-2">Free</h3>
      {free.length === 0 ? (
        <p className="text-sm text-muted">Nobody.</p>
      ) : (
        <ul className="space-y-2">
          {free.map((p) => (
            <PersonLine key={p.id} p={p} />
          ))}
        </ul>
      )}

      {notFree.length > 0 && (
        <>
          <h3 className="label-cond text-sm text-muted mt-5 mb-2">Not marked free</h3>
          <ul className="space-y-2 opacity-70">
            {notFree.map((p) => (
              <PersonLine
                key={p.id}
                p={p}
                note={(slotsInView.get(p.id)?.length ?? 0) === 0 ? "hasn't set hours" : undefined}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function PersonLine({ p, note }: { p: Profile; note?: string }) {
  return (
    <li className="flex items-center gap-2.5 text-sm">
      <Avatar person={p} size={28} hollow={!!note} />
      <span className="font-medium truncate">{p.full_name || p.email}</span>
      {note && <span className="text-xs text-muted">{note}</span>}
      {p.phone && (
        <span className="ml-auto flex gap-1 shrink-0">
          <a className="rounded-md px-2 py-0.5 text-ridge font-semibold hover:bg-ridge-soft" href={`sms:${telHref(p.phone)}`}>
            Text
          </a>
          <a className="rounded-md px-2 py-0.5 text-ridge font-semibold hover:bg-ridge-soft" href={`tel:${telHref(p.phone)}`}>
            Call
          </a>
        </span>
      )}
    </li>
  );
}

// ---------- One rep, when the chart is filtered to them ----------
function RepPanel({
  rep,
  availability,
  hoursInView,
  onBack,
}: {
  rep: Profile;
  availability?: Availability;
  hoursInView: number;
  onBack: () => void;
}) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <Avatar person={rep} size={44} hollow={hoursInView === 0} />
        <h2 className="display text-xl flex-1 min-w-0 truncate">{rep.full_name || rep.email}</h2>
        <button className="btn btn-quiet !px-2.5 !py-1.5 text-sm" onClick={onBack}>
          Show everyone
        </button>
      </div>
      <p className="text-sm text-muted mt-1">
        {hoursInView} {hoursInView === 1 ? "hour" : "hours"} a week
        {availability ? `, set in ${tzLabel(availability.timezone)} time` : ""}.
      </p>
      <div className="mt-4 text-sm">
        {rep.phone ? (
          <p className="flex items-center gap-1">
            <span className="font-medium mr-auto">{rep.phone}</span>
            <a className="rounded-md px-2 py-0.5 text-ridge font-semibold hover:bg-ridge-soft" href={`sms:${telHref(rep.phone)}`}>
              Text
            </a>
            <a className="rounded-md px-2 py-0.5 text-ridge font-semibold hover:bg-ridge-soft" href={`tel:${telHref(rep.phone)}`}>
              Call
            </a>
          </p>
        ) : (
          <p className="text-muted">No phone on file</p>
        )}
        <a className="block text-muted mt-1 hover:text-ridge" href={`mailto:${rep.email}`}>
          {rep.email}
        </a>
      </div>
      {availability?.notes && (
        <blockquote className="mt-4 border-l-4 border-ridge pl-3 text-sm leading-relaxed">{availability.notes}</blockquote>
      )}
    </div>
  );
}

// ---------- Roster ----------
function Roster({
  members,
  avail,
  meId,
  onShow,
  onUpdate,
}: {
  members: Profile[];
  avail: Map<string, Availability>;
  meId: string;
  onShow: (id: string) => void;
  onUpdate: (m: Profile, change: { new_role?: "rep" | "admin"; new_status?: "active" | "archived" }) => void;
}) {
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const archivedCount = members.filter((m) => m.status === "archived").length;
  const q = query.trim().toLowerCase();
  const rows = members
    .filter((m) => (showArchived ? true : m.status === "active"))
    .filter((m) => !q || `${m.full_name} ${m.email} ${m.phone}`.toLowerCase().includes(q))
    .sort((a, b) => (a.role === b.role ? 0 : a.role === "admin" ? -1 : 1) || a.full_name.localeCompare(b.full_name));

  return (
    <section className="mt-12">
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <h2 className="display text-2xl mr-auto">Roster</h2>
        <input
          className="field !w-56 !py-2"
          type="search"
          placeholder="Search the roster"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search roster"
        />
        {archivedCount > 0 && (
          <label className="flex items-center gap-2 text-sm pb-2">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            Show archived ({archivedCount})
          </label>
        )}
      </div>

      <ul className="card divide-y divide-line overflow-hidden">
        {rows.length === 0 && <li className="px-4 py-6 text-muted text-sm">No one matches that search.</li>}
        {rows.map((m) => {
          const a = avail.get(m.id);
          const hours = a?.slots.length ?? 0;
          const isMe = m.id === meId;
          return (
            <li key={m.id} className={`px-4 py-4 grid gap-3 md:grid-cols-[1.4fr_1.2fr_1fr_12rem] md:items-center ${m.status === "archived" ? "opacity-60" : ""}`}>
              <div className="min-w-0 flex gap-3 items-start">
                <Avatar person={m} size={38} hollow={m.role === "rep" && hours === 0} className="mt-0.5" />
                <div className="min-w-0">
                <p className="font-semibold truncate">
                  {m.full_name || <span className="text-muted">No name</span>}
                  {m.role === "admin" && (
                    <span className="ml-2 align-middle text-xs font-semibold text-ridge bg-ridge-soft rounded px-1.5 py-0.5">
                      Admin
                    </span>
                  )}
                  {m.status === "archived" && (
                    <span className="ml-2 align-middle text-xs font-semibold text-muted bg-surface rounded px-1.5 py-0.5">
                      Archived
                    </span>
                  )}
                </p>
                {a?.notes && <p className="text-sm text-muted mt-0.5 line-clamp-2">{a.notes}</p>}
                </div>
              </div>

              <div className="text-sm min-w-0">
                {m.phone ? (
                  <a className="block font-medium hover:text-ridge" href={`tel:${telHref(m.phone)}`}>
                    {m.phone}
                  </a>
                ) : (
                  <span className="block text-muted">No phone</span>
                )}
                <a className="block text-muted truncate hover:text-ridge" href={`mailto:${m.email}`}>
                  {m.email}
                </a>
              </div>

              <div className="text-sm">
                {m.role === "admin" ? (
                  <span className="text-muted">Admins aren&apos;t on the chart</span>
                ) : hours > 0 ? (
                  <>
                    <button className="font-semibold text-ridge hover:underline underline-offset-2" onClick={() => onShow(m.id)} disabled={m.role !== "rep" || m.status !== "active"}>
                      {hours} {hours === 1 ? "hr" : "hrs"} a week
                    </button>
                    <span className="block text-muted">
                      {tzLabel(a!.timezone)}, updated {new Date(a!.updated_at).toLocaleDateString([], { month: "short", day: "numeric" })}
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span className="w-2 h-2 rounded-full bg-blaze" aria-hidden />
                    Hasn&apos;t set hours
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1 md:justify-end">
                {!isMe && m.status === "active" && (
                  <button
                    className="btn btn-quiet !px-2.5 !py-1.5 text-sm"
                    onClick={() => onUpdate(m, { new_role: m.role === "admin" ? "rep" : "admin" })}
                  >
                    {m.role === "admin" ? "Remove admin" : "Make admin"}
                  </button>
                )}
                {!isMe && (
                  <button
                    className="btn btn-quiet !px-2.5 !py-1.5 text-sm"
                    onClick={() => onUpdate(m, { new_status: m.status === "active" ? "archived" : "active" })}
                  >
                    {m.status === "active" ? "Archive" : "Restore"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function telHref(phone: string) {
  return phone.replace(/[^\d+]/g, "");
}
