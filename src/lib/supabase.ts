import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Supabase's newer "publishable" key or the older "anon" key both work here.
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;

/** Returns the Supabase client, or null if the env vars aren't set yet. */
export function getSupabase(): SupabaseClient | null {
  if (!url || !key) return null;
  if (!client) client = createClient(url, key);
  return client;
}

export type Role = "rep" | "admin";
export type Status = "active" | "archived";

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: Role;
  status: Status;
  created_at: string;
};

export type Availability = {
  user_id: string;
  timezone: string;
  slots: number[];
  notes: string;
  updated_at: string;
};

/** Turns Supabase's auth errors into plain instructions. */
export function friendlyError(message: string | undefined): string {
  const m = (message || "").toLowerCase();
  if (m.includes("invalid login credentials"))
    return "That email and password don't match. Check them and try again.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "There's already a login for that email. Log in instead.";
  if (m.includes("email not confirmed"))
    return "Confirm your email first. Check your inbox for the link.";
  if (m.includes("password") && m.includes("6"))
    return "Use a password with at least 6 characters.";
  if (m.includes("rate limit"))
    return "Too many tries in a row. Wait a minute and try again.";
  if (m.includes("failed to fetch") || m.includes("network"))
    return "Couldn't reach the server. Check your connection and try again.";
  return message || "Something went wrong. Try again.";
}
