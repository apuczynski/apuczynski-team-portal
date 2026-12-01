"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabase, type Availability, type Profile } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { guessTimezone, timezoneOptions } from "@/lib/schedule";
import { AvailabilityGrid } from "@/components/AvailabilityGrid";
import { CenterMessage, Loading, NotConfigured, Shell } from "@/components/Shell";
import { Field } from "@/components/AuthLayout";

type Draft = { timezone: string; slots: Set<number>; notes: string };

const snapshot = (d: Draft) => JSON.stringify([d.timezone, [...d.slots].sort((a, b) => a - b), d.notes.trim()]);

export default function PortalPage() {
  const auth = useAuth("user");
  const { user, profile } = auth;

  const [draft, setDraft] = useState<Draft | null>(null);
  const [savedSnap, setSavedSnap] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const savedTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(savedTimer.current), []);

  // Load this rep's availability.
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !user) return;
    sb.from("availability")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) return setLoadError(error.message);
        const row = data as Availability | null;
        const d: Draft = {
          timezone: row?.timezone || guessTimezone(),
          slots: new Set(row?.slots ?? []),
          notes: row?.notes ?? "",
        };
        setDraft(d);
        setSavedSnap(snapshot(d));
        // A brand-new rep has an empty row; don't claim it was "saved".
        setSavedAt(row && row.slots.length + row.notes.length > 0 ? row.updated_at : null);
      });
  }, [user]);

  const dirty = draft ? snapshot(draft) !== savedSnap : false;

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function paint(slots: number[], on: boolean) {
    setDraft((d) => {
      if (!d) return d;
      const next = new Set(d.slots);
      slots.forEach((s) => (on ? next.add(s) : next.delete(s)));
      return { ...d, slots: next };
    });
  }

  async function save() {
    const sb = getSupabase();
    if (!sb || !user || !draft) return;
    setSaving(true);
    setSaveError(null);
    const payload = {
      timezone: draft.timezone,
      slots: [...draft.slots].sort((a, b) => a - b),
      notes: draft.notes.trim(),
    };
    let { data, error } = await sb.from("availability").update(payload).eq("user_id", user.id).select().maybeSingle();
    if (!error && !data) {
      // No row yet (only happens if they signed up before the database was set up).
      ({ data, error } = await sb
        .from("availability")
        .insert({ user_id: user.id, ...payload })
        .select()
        .maybeSingle());
    }
    setSaving(false);
    if (error) return setSaveError("Couldn't save. Check your connection and try again.");
    setSavedSnap(snapshot(draft));
    setSavedAt((data as Availability | null)?.updated_at ?? new Date().toISOString());
    setJustSaved(true);
    try {
      navigator.vibrate?.([10, 60, 18]);
    } catch {
      /* no haptics */
    }
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setJustSaved(false), 2600);
  }

  const hoursPerWeek = draft?.slots.size ?? 0;
  const tzChoices = useMemo(() => timezoneOptions(draft?.timezone), [draft?.timezone]);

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

  return (
    <Shell profile={profile} onSignOut={auth.signOut} current="portal">
      {firstName && <p className="label-cond text-turf text-lg mb-1">Hey {firstName}.</p>}
      <h1 className="display text-4xl sm:text-5xl max-w-xl">When can you take training calls?</h1>
      <p className="text-muted mt-3 max-w-lg leading-relaxed">
        Highlight every hour you could jump on a call in a normal week. Tap an hour, or drag to fill a bunch at
        once. To scroll, swipe on the times along the left.
      </p>

      {loadError && <p className="text-danger mt-6">Couldn&apos;t load your hours: {loadError}</p>}

      {draft && (
        <>
          <div className="flex flex-wrap items-end gap-3 mt-6 mb-3">
            <label className="block">
              <span className="block text-sm font-semibold mb-1.5">Your timezone</span>
              <select
                className="field !w-auto !py-2"
                value={draft.timezone}
                onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
              >
                {tzChoices.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="ml-auto flex items-end gap-1">
              {hoursPerWeek > 0 && (
                <button
                  type="button"
                  className="btn btn-quiet !px-2.5 !py-1.5 text-sm"
                  onClick={() => setDraft({ ...draft, slots: new Set() })}
                >
                  Clear
                </button>
              )}
              <p className="hours-badge" aria-live="polite">
                <span key={hoursPerWeek} className="hours-num">
                  {hoursPerWeek}
                </span>
                <span className="text-sm font-semibold">{hoursPerWeek === 1 ? "hr" : "hrs"} / week</span>
              </p>
            </div>
          </div>

          <div className="bg-card border border-line rounded-2xl p-2 sm:p-4 shadow-[0_1px_0_rgb(21_36_28/0.04)]">
            <AvailabilityGrid selected={draft.slots} onPaint={paint} />
          </div>

          <div className="mt-6">
            <Field label="Anything we should know?">
              <textarea
                className="field min-h-24"
                maxLength={1000}
                placeholder="Free late nights after knocking. No Sundays."
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              />
            </Field>
          </div>

          {profile && <InfoForm key={profile.id} profile={profile} />}

          {/* Save bar */}
          <div className={`save-bar ${dirty ? "is-dirty" : ""} ${justSaved ? "is-saved" : ""}`}>
            <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
              <p className="text-sm flex-1 min-w-0" role="status" aria-live="polite">
                {saveError ? (
                  <span className="text-danger font-medium">{saveError}</span>
                ) : justSaved ? (
                  <span className="font-semibold text-turf">
                    You&apos;re on the board. Your manager can see your hours.
                  </span>
                ) : dirty ? (
                  <span className="font-medium">Unsaved changes</span>
                ) : savedAt ? (
                  <span className="text-muted">Saved {formatWhen(savedAt)}</span>
                ) : (
                  <span className="text-muted">Pick your hours, then save.</span>
                )}
              </p>
              <button
                className={`btn btn-primary save-btn ${justSaved ? "done" : ""}`}
                onClick={save}
                disabled={saving || (!dirty && !justSaved)}
              >
                {justSaved ? (
                  <>
                    <CheckIcon /> Saved
                  </>
                ) : saving ? (
                  "Saving…"
                ) : (
                  "Save availability"
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </Shell>
  );
}

function CheckIcon() {
  return (
    <svg className="check-draw" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 12.5l5 5L20 6.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Name + phone editor. Kept separate so typing here doesn't touch the grid's state. */
function InfoForm({ profile }: { profile: Profile }) {
  const [saved, setSaved] = useState({ name: profile.full_name, phone: profile.phone });
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const changed = name.trim() !== saved.name || phone.trim() !== saved.phone;

  async function save() {
    const sb = getSupabase();
    if (!sb) return;
    setStatus("saving");
    const next = { name: name.trim(), phone: phone.trim() };
    const { error } = await sb
      .from("profiles")
      .update({ full_name: next.name, phone: next.phone })
      .eq("id", profile.id);
    if (error) return setStatus("error");
    setSaved(next);
    setStatus("saved");
  }

  return (
    <section className="mt-10 pt-8 border-t border-line">
      <h2 className="display text-2xl mb-4">Your info</h2>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Full name">
          <input
            className="field"
            maxLength={100}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setStatus("idle");
            }}
          />
        </Field>
        <Field label="Phone">
          <input
            className="field"
            type="tel"
            maxLength={30}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setStatus("idle");
            }}
          />
        </Field>
      </div>
      <p className="text-sm text-muted mt-3">Email: {profile.email}</p>
      <div className="flex items-center gap-3 mt-4">
        <button className="btn btn-quiet border border-line" onClick={save} disabled={!changed || status === "saving"}>
          {status === "saving" ? "Saving…" : "Save info"}
        </button>
        {status === "saved" && <span className="text-sm text-muted">Saved</span>}
        {status === "error" && <span className="text-sm text-danger">Couldn&apos;t save. Try again.</span>}
      </div>
    </section>
  );
}

function formatWhen(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
