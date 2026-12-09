"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { friendlyError, getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { AuthLayout, Field, FormError } from "@/components/AuthLayout";
import { NotConfigured } from "@/components/Shell";

export default function SignupPage() {
  const router = useRouter();
  const { configured, user, loading } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace("/");
  }, [loading, user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    if (password.length < 6) {
      setError("Use a password with at least 6 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim(), phone: phone.trim() } },
    });
    setBusy(false);
    if (error) return setError(friendlyError(error.message));
    // If Supabase requires email confirmation there's no session yet.
    if (!data.session) return setCheckEmail(true);
    router.replace("/home");
  }

  if (!configured) return <NotConfigured />;

  if (checkEmail) {
    return (
      <AuthLayout trail="Almost in" heading="Check your email" sub={`We sent a confirmation link to ${email}.`}>
        <p className="text-muted">Open it on this device, then come back and log in.</p>
        <Link href="/login" className="btn btn-primary w-full mt-6">
          Go to log in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout trail="Base camp" heading="Join the crew" sub="Takes 30 seconds. Then you're in.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name">
          <input
            className="field"
            autoComplete="name"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Phone" hint="So your manager can text you about calls.">
          <input
            className="field"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            maxLength={30}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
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
        <Field label="Password" hint="At least 6 characters.">
          <input
            className="field"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <FormError message={error} />
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Joining…" : "Join the crew"}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Already have one?{" "}
        <Link href="/login" className="font-semibold text-ridge underline underline-offset-2">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
