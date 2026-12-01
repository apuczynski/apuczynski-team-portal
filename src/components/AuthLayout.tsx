import type { CSSProperties, ReactNode } from "react";
import { TEAM_NAME } from "@/lib/config";

/** Split layout for log in / sign up: team name block + form card. */
export function AuthLayout({ heading, sub, children }: { heading: string; sub: string; children: ReactNode }) {
  return (
    <main className="flex-1 flex flex-col md:flex-row">
      <section className="bg-turf text-white px-6 pt-10 pb-8 md:w-[44%] md:p-12 md:flex md:flex-col md:justify-end relative overflow-hidden">
        <WeekMotif />
        <p className="display text-5xl md:text-7xl relative">{TEAM_NAME}</p>
        <p className="mt-3 text-white/85 max-w-[15rem] sm:max-w-xs relative">Set your training call hours and keep your info current.</p>
      </section>
      <section className="flex-1 flex items-start md:items-center justify-center px-6 py-8 md:py-12">
        <div className="w-full max-w-sm">
          <h1 className="display text-3xl">{heading}</h1>
          <p className="text-muted mt-1 mb-6">{sub}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

/** A faint week grid with a few highlighted hours — echoes the availability grid inside. */
function WeekMotif() {
  const on = new Set([3, 4, 10, 11, 12, 17, 24, 25, 31, 32, 38, 45, 46, 52, 53]);
  return (
    <div
      aria-hidden
      className="absolute right-[-2.5rem] top-4 md:right-[-1.5rem] md:top-12 grid grid-cols-7 gap-1.5 opacity-40 md:opacity-60 rotate-[-6deg]"
    >
      {Array.from({ length: 56 }, (_, i) => (
        <span key={i} className="w-6 h-4 md:w-9 md:h-6 rounded-[4px] bg-white/10 overflow-hidden">
          {on.has(i) && (
            <span className="motif-on block h-full bg-hi" style={{ "--i": [...on].indexOf(i) } as CSSProperties} />
          )}
        </span>
      ))}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-danger text-sm font-medium bg-danger/5 border border-danger/20 rounded-lg px-3 py-2">
      {message}
    </p>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted mt-1">{hint}</span>}
    </label>
  );
}
