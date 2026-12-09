import { Fragment, type ReactNode } from "react";

const URL_RE = /(https?:\/\/[^\s<>"')\]]+)/g;

/** Plain text with links made clickable (only http/https). */
export function Linkify({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer">
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function safeUrl(url: string): string | null {
  const u = url.trim();
  if (!u) return null;
  const withScheme = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  try {
    const parsed = new URL(withScheme);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Turns a YouTube / Loom / Vimeo / Google Drive link into an embeddable player URL. */
export function embedUrl(raw: string): string | null {
  const url = safeUrl(raw);
  if (!url) return null;
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
  if (host === "youtu.be") return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.searchParams.get("v")) return `https://www.youtube.com/embed/${u.searchParams.get("v")}`;
    const m = u.pathname.match(/^\/(shorts|embed|live)\/([\w-]+)/);
    if (m) return `https://www.youtube.com/embed/${m[2]}`;
  }
  if (host === "loom.com") {
    const m = u.pathname.match(/^\/(share|embed)\/([\w-]+)/);
    if (m) return `https://www.loom.com/embed/${m[2]}`;
  }
  if (host === "vimeo.com") {
    const m = u.pathname.match(/^\/(\d+)/);
    if (m) return `https://player.vimeo.com/video/${m[1]}`;
  }
  if (host === "player.vimeo.com") return url;
  if (host === "drive.google.com") {
    const m = u.pathname.match(/\/file\/d\/([\w-]+)/);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  }
  return null;
}

const DAY = 86400000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today", "Yesterday", "Mon, Dec 8" */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
}

/** Due-date badge text + tone. */
export function dueInfo(iso: string | null, done = false): { text: string; tone: "late" | "soon" | "ok" | "muted" } | null {
  if (!iso) return null;
  const due = new Date(iso);
  const days = Math.round((startOfDay(due) - startOfDay(new Date())) / DAY);
  const time = due.getHours() || due.getMinutes() ? ` ${timeLabel(iso)}` : "";
  if (done) return { text: `Due ${shortDate(iso)}`, tone: "muted" };
  if (due.getTime() < Date.now()) return { text: `Overdue, was ${shortDate(iso)}`, tone: "late" };
  if (days === 0) return { text: `Due today${time}`, tone: "soon" };
  if (days === 1) return { text: `Due tomorrow${time}`, tone: "soon" };
  if (days < 7) return { text: `Due ${due.toLocaleDateString([], { weekday: "long" })}${time}`, tone: "ok" };
  return { text: `Due ${shortDate(iso)}`, tone: "ok" };
}

export function plural(n: number, one: string, many = `${one}s`): ReactNode {
  return `${n} ${n === 1 ? one : many}`;
}
