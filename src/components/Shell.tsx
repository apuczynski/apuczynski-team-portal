"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  CalendarClock,
  ClipboardCheck,
  GraduationCap,
  House,
  LogOut,
  MessageSquare,
  ScrollText,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Profile } from "@/lib/supabase";
import { Avatar } from "./Avatar";
import { BottomSheet } from "./BottomSheet";
import { BrandLockup, ridgesSrc } from "./Brand";

export type Section = "home" | "chat" | "assignments" | "classroom" | "scripts" | "portal" | "admin";

type NavItem = { key: Section; href: string; label: string; short?: string; icon: LucideIcon; admin?: boolean };

const NAV: NavItem[] = [
  { key: "home", href: "/home", label: "Home", icon: House },
  { key: "chat", href: "/chat", label: "Chat", icon: MessageSquare },
  { key: "assignments", href: "/assignments", label: "Assignments", short: "Tasks", icon: ClipboardCheck },
  { key: "classroom", href: "/classroom", label: "Classroom", short: "Learn", icon: GraduationCap },
  { key: "scripts", href: "/scripts", label: "Scripts", icon: ScrollText },
  { key: "portal", href: "/portal", label: "Training calls", icon: CalendarClock },
  { key: "admin", href: "/admin", label: "Team", icon: Users, admin: true },
];
const TABS: Section[] = ["home", "chat", "assignments", "classroom", "scripts"];

type Props = {
  profile: Profile | null;
  onSignOut: () => void;
  current: Section;
  wide?: boolean;
  /** Full-height page that manages its own scrolling (chat). */
  flush?: boolean;
  children: ReactNode;
};

/** App frame: sidebar on desktop, top bar + bottom tabs on phones. */
export function Shell({ profile, onSignOut, current, wide, flush, children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = profile?.role === "admin";
  const items = NAV.filter((n) => !n.admin || isAdmin);
  const width = wide ? "max-w-6xl" : "max-w-3xl";
  const me = profile ?? { id: "me", full_name: "", email: "" };

  return (
    <div className="hub">
      {/* Desktop sidebar */}
      <aside className="hub-sidebar">
        <div className="side-ridges" style={{ backgroundImage: `url(${ridgesSrc})` }} aria-hidden />
        <Link href="/home" className="px-5 pt-6 pb-8 block">
          <BrandLockup />
        </Link>
        <nav className="flex flex-col gap-1 px-3" aria-label="Main">
          {items.map((n) => (
            <Link
              key={n.key}
              href={n.href}
              className={`side-link ${current === n.key ? "is-active" : ""}`}
              aria-current={current === n.key ? "page" : undefined}
            >
              <n.icon size={19} strokeWidth={2.2} aria-hidden />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto p-4 flex items-center gap-2.5 relative">
          <Avatar person={me} size={36} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{profile?.full_name || profile?.email}</p>
            <p className="font-mono text-[0.62rem] tracking-[0.14em] uppercase text-white/60">{isAdmin ? "Admin" : "Crew"}</p>
          </div>
          <button onClick={onSignOut} className="side-icon-btn" aria-label="Log out" title="Log out">
            <LogOut size={18} aria-hidden />
          </button>
        </div>
      </aside>

      <div className="hub-main">
        {/* Phone top bar */}
        <header className="hub-topbar">
          <Link href="/home" className="min-w-0">
            <BrandLockup />
          </Link>
          <button className="ml-auto rounded-full" onClick={() => setMenuOpen(true)} aria-label="Account menu">
            <Avatar person={me} size={32} />
          </button>
        </header>

        {flush ? (
          <main className="hub-flush">{children}</main>
        ) : (
          <main className={`${width} w-full mx-auto px-4 pt-6 hub-pad flex-1`}>{children}</main>
        )}
      </div>

      {/* Phone tab bar */}
      <nav className="hub-tabbar" aria-label="Main">
        {TABS.map((key) => {
          const n = NAV.find((x) => x.key === key)!;
          const active = current === key;
          return (
            <Link
              key={key}
              href={n.href}
              className={`tab-link ${active ? "is-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <n.icon size={22} strokeWidth={2.2} aria-hidden />
              <span>{n.short ?? n.label}</span>
            </Link>
          );
        })}
      </nav>

      <BottomSheet open={menuOpen} onClose={() => setMenuOpen(false)} label="Account">
        <div className="flex items-center gap-3 pb-4 mb-2 border-b border-line">
          <Avatar person={me} size={44} />
          <div className="min-w-0">
            <p className="font-semibold truncate">{profile?.full_name}</p>
            <p className="text-sm text-muted truncate">{profile?.email}</p>
          </div>
        </div>
        {items
          .filter((n) => !TABS.includes(n.key))
          .map((n) => (
            <Link key={n.key} href={n.href} className="menu-row" onClick={() => setMenuOpen(false)}>
              <n.icon size={20} aria-hidden /> {n.label}
            </Link>
          ))}
        <button className="menu-row w-full text-danger" onClick={onSignOut}>
          <LogOut size={20} aria-hidden /> Log out
        </button>
      </BottomSheet>
    </div>
  );
}

/** Full-page message (loading, not configured, errors). */
export function CenterMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="flex-1 grid place-items-center px-6 py-16">
      <div className="max-w-md text-center">
        <h1 className="display text-2xl mb-3">{title}</h1>
        {children && <div className="text-muted leading-relaxed">{children}</div>}
      </div>
    </main>
  );
}

export function NotConfigured() {
  return (
    <CenterMessage title="Almost there">
      The site isn&apos;t connected to Supabase yet. Add <code className="text-ink">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
      <code className="text-ink">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env.production</code>, then
      redeploy.
    </CenterMessage>
  );
}

export function Loading() {
  return (
    <main className="flex-1 grid place-items-center min-h-dvh">
      <p className="text-muted" role="status">
        Loading…
      </p>
    </main>
  );
}

/** Page title row with an optional action on the right. */
export function PageHeader({
  title,
  trail,
  sub,
  action,
}: {
  title: string;
  /** Mono eyebrow with the blaze tab, above the headline. */
  trail?: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-4 mb-7">
      <div className="mr-auto min-w-0">
        {trail && <p className="trail mb-3">{trail}</p>}
        <h1 className="display display-page">{title}</h1>
        {sub && <p className="text-muted mt-3">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
