import type { Profile } from "@/lib/supabase";

// Background / text pairs from the site palette.
const SWATCHES: [string, string][] = [
  ["#1e5b3e", "#ffffff"],
  ["#ffc53d", "#15241c"],
  ["#2f7d57", "#ffffff"],
  ["#ffe08a", "#15241c"],
  ["#15432d", "#ffffff"],
  ["#f0961c", "#15241c"],
  ["#cfe0d4", "#15432d"],
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function initials(p: Pick<Profile, "full_name" | "email">) {
  const parts = (p.full_name || p.email || "?").trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/** Initials in a colored circle. `hollow` = dashed outline (e.g. hasn't set hours). */
export function Avatar({
  person,
  size = 36,
  hollow = false,
  className = "",
}: {
  person: Pick<Profile, "id" | "full_name" | "email">;
  size?: number;
  hollow?: boolean;
  className?: string;
}) {
  const [bg, fg] = SWATCHES[hash(person.id) % SWATCHES.length];
  return (
    <span
      aria-hidden
      className={`avatar ${hollow ? "avatar--hollow" : ""} ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        ...(hollow ? {} : { background: bg, color: fg }),
      }}
    >
      {initials(person)}
    </span>
  );
}

/** Up to `max` overlapping avatars, then "+n". */
export function AvatarStack({ people, max = 4, size = 26 }: { people: Profile[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="avatar-stack" aria-hidden>
      {shown.map((p) => (
        <Avatar key={p.id} person={p} size={size} />
      ))}
      {extra > 0 && (
        <span className="avatar avatar--more" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
          +{extra}
        </span>
      )}
    </span>
  );
}
