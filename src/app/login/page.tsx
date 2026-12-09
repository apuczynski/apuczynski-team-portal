"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { friendlyError, getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { AuthLayout, Field, FormError } from "@/components/AuthLayout";
import { NotConfigured } from "@/components/Shell";

export default function LoginPage() {
  const router = useRouter();
  const { configured, user, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already logged in? Skip the form.
  useEffect(() => {
    if (!loading && user) router.replace("/");
  }, [loading, user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(friendlyError(error.message));
      setBusy(false);
      return;
    }
    router.replace("/");
  }

  if (!configured) return <NotConfigured />;

  return (
    <AuthLayout trail="Crew hub" heading="Log in" sub="Use the email and password you signed up with.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <input
            className="field"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password">
          <input
            className="field"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <FormError message={error} />
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        New to the crew?{" "}
        <Link href="/signup" className="font-semibold text-ridge underline underline-offset-2">
          Join here
        </Link>
      </p>
    </AuthLayout>
  );
}
