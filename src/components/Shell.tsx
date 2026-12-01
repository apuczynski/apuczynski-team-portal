"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { TEAM_NAME } from "@/lib/config";
import type { Profile } from "@/lib/supabase";

type Props = {
  profile: Profile | null;
  onSignOut: () => void;
  current: "portal" | "admin";
  wide?: boolean;
  children: ReactNode;
};

/** Header + page container used by the logged-in pages. */
export function Shell({ profile, onSignOut, current, wide, children }: Props) {
  const isAdmin = profile?.role === "admin";
  const width = wide ? "max-w-6xl" : "max-w-3xl";
  return (
    <>
      <header className="bg-turf text-white">
        <div className={`${width} mx-auto px-4 h-14 flex items-center gap-3`}>
          <Link href="/" className="display text-xl tracking-tight truncate min-w-0 shrink">
            {TEAM_NAME}
          </Link>
          {isAdmin && (
            <nav className="flex gap-1 sm:ml-2 text-sm shrink-0">
              <NavLink href="/admin" active={current === "admin"}>
                Team
              </NavLink>
              <NavLink href="/portal" active={current === "portal"}>
                My hours
              </NavLink>
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3 min-w-0">
            <span className="hidden sm:block text-sm text-white/80 truncate">{profile?.full_name || profile?.email}</span>
            <button onClick={onSignOut} className="text-sm font-semibold rounded-lg px-3 py-1.5 whitespace-nowrap hover:bg-white/10">
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className={`${width} w-full mx-auto px-4 pt-6 pb-28 flex-1`}>{children}</main>
    </>
  );
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-lg px-2.5 py-1.5 font-semibold whitespace-nowrap ${
        active ? "bg-white/15 text-white" : "text-white/75 hover:text-white hover:bg-white/10"
      }`}
    >
      {children}
    </Link>
  );
}

/** Full-page message (loading, not configured, errors). */
export function CenterMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="flex-1 grid place-items-center px-6 py-16">
      <div className="max-w-md text-center">
        <h1 className="display text-3xl mb-3">{title}</h1>
        {children && <div className="text-muted leading-relaxed">{children}</div>}
      </div>
    </main>
  );
}

export function NotConfigured() {
  return (
    <CenterMessage title="Almost there">
      The site isn&apos;t connected to Supabase yet. Add <code className="text-ink">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
      <code className="text-ink">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in your Vercel project settings, then
      redeploy.
    </CenterMessage>
  );
}

export function Loading() {
  return (
    <main className="flex-1 grid place-items-center">
      <p className="text-muted" role="status">
        Loading…
      </p>
    </main>
  );
}
