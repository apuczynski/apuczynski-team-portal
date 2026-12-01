"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { getSupabase, type Profile } from "./supabase";

type AuthState = {
  loading: boolean;
  configured: boolean;
  user: User | null;
  profile: Profile | null;
  profileError: string | null;
};

/**
 * Who's logged in, plus their profile row.
 * require: "user" sends logged-out visitors to /login.
 * require: "admin" also sends non-admins to /portal.
 */
export function useAuth(require?: "user" | "admin") {
  const router = useRouter();
  const [state, setState] = useState<AuthState>(() => ({
    loading: getSupabase() !== null,
    configured: getSupabase() !== null,
    user: null,
    profile: null,
    profileError: null,
  }));

  // Track the session.
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      setState((s) => {
        const user = session?.user ?? null;
        if (user?.id === s.user?.id && !s.loading) return s;
        return { ...s, user, profile: user ? s.profile : null, loading: !!user };
      });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Load the profile whenever the user changes.
  const userId = state.user?.id;
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    let cancelled = false;
    sb.from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        setState((s) => ({
          ...s,
          loading: false,
          profile: (data as Profile) ?? null,
          profileError: error
            ? error.message
            : data
              ? null
              : "Your account isn't set up in the database yet. Ask your manager to finish setup.",
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Redirects.
  useEffect(() => {
    if (state.loading || !state.configured) return;
    if (require && !state.user) router.replace("/login");
    else if (require === "admin" && state.profile && state.profile.role !== "admin") router.replace("/portal");
  }, [require, router, state.loading, state.configured, state.user, state.profile]);

  async function signOut() {
    await getSupabase()?.auth.signOut();
    router.replace("/login");
  }

  return { ...state, signOut };
}
