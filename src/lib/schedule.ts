// Availability is stored as "hour of the week" numbers in the rep's own timezone:
//   slot = day * 24 + hour, where day 0 = Monday and hour 0 = midnight.
//   e.g. Monday 9am = 9, Tuesday 9pm = 45, Sunday 11pm = 167.

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const SLOTS_PER_WEEK = 168;

/** Hours shown on the rep's grid: 7am up to 11pm. */
export const GRID_START_HOUR = 7;
export const GRID_END_HOUR = 23; // exclusive — last row is 10pm–11pm

export const slotOf = (day: number, hour: number) => day * 24 + hour;
export const dayOf = (slot: number) => Math.floor(slot / 24);
export const hourOf = (slot: number) => slot % 24;

export function formatHour(h: number): string {
  const hh = ((h % 24) + 24) % 24;
  if (hh === 0) return "12am";
  if (hh === 12) return "12pm";
  return hh < 12 ? `${hh}am` : `${hh - 12}pm`;
}

/** "Tue 9pm–10pm" */
export function formatSlot(slot: number, long = false): string {
  const day = long ? DAY_NAMES[dayOf(slot)] : DAYS[dayOf(slot)];
  return `${day} ${formatHour(hourOf(slot))}–${formatHour(hourOf(slot) + 1)}`;
}

export const TIMEZONES: { id: string; label: string }[] = [
  { id: "America/New_York", label: "Eastern" },
  { id: "America/Chicago", label: "Central" },
  { id: "America/Denver", label: "Mountain" },
  { id: "America/Phoenix", label: "Arizona" },
  { id: "America/Los_Angeles", label: "Pacific" },
  { id: "America/Anchorage", label: "Alaska" },
  { id: "Pacific/Honolulu", label: "Hawaii" },
];

export function tzLabel(tz: string): string {
  return TIMEZONES.find((t) => t.id === tz)?.label ?? tz.replace(/_/g, " ").split("/").pop() ?? tz;
}

export function guessTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  } catch {
    return "America/New_York";
  }
}

/** The timezone list, plus `extra` if it isn't already in there. */
export function timezoneOptions(extra?: string) {
  if (!extra || TIMEZONES.some((t) => t.id === extra)) return TIMEZONES;
  return [...TIMEZONES, { id: extra, label: tzLabel(extra) }];
}

/** Minutes ahead of UTC for a timezone at a given moment (e.g. New York in winter = -300). */
export function tzOffsetMinutes(tz: string, at: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    const exact = at.getTime() - at.getMilliseconds();
    return Math.round((asUtc - exact) / 60000);
  } catch {
    return 0;
  }
}

/**
 * Move a rep's slots from their timezone into another one (for the admin's chart).
 * Uses today's offsets, so it stays right across daylight-saving changes.
 */
export function convertSlots(slots: number[], fromTz: string, toTz: string, at: Date = new Date()): number[] {
  if (fromTz === toTz) return slots;
  const shift = Math.round((tzOffsetMinutes(toTz, at) - tzOffsetMinutes(fromTz, at)) / 60);
  if (shift === 0) return slots;
  return slots.map((s) => (((s + shift) % SLOTS_PER_WEEK) + SLOTS_PER_WEEK) % SLOTS_PER_WEEK);
}

/** Every slot in an hour range for one day, or across the whole week for one hour. */
export function daySlots(day: number, startHour: number, endHour: number): number[] {
  const out: number[] = [];
  for (let h = startHour; h < endHour; h++) out.push(slotOf(day, h));
  return out;
}
export function hourSlots(hour: number): number[] {
  return DAYS.map((_, d) => slotOf(d, hour));
}
