import type { ReactNode } from "react";
import { BrandLockup, RidgesArt } from "./Brand";

/** Log in / join: the ridges and tagline on one side, the form on fog. */
export function AuthLayout({
  trail,
  heading,
  sub,
  children,
}: {
  trail: string;
  heading: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <main className="flex-1 flex flex-col md:flex-row">
      <section className="auth-hero ridges grain">
        <RidgesArt position="center 70%" />
        <BrandLockup />
        <div className="mt-auto pt-16">
          <p className="display auth-tagline">
            We move
            <br />
            mountains.
          </p>
          <p className="signature text-white/85 mt-4 text-lg">The climb starts at the door.</p>
        </div>
      </section>
      <section className="flex-1 flex items-start md:items-center justify-center px-6 py-10 md:py-12">
        <div className="w-full max-w-sm">
          <p className="trail mb-3">{trail}</p>
          <h1 className="display text-3xl">{heading}</h1>
          <p className="text-muted mt-3 mb-7">{sub}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm font-medium rounded-2xl px-4 py-2.5 bg-blaze-soft text-[#8a3412]">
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
