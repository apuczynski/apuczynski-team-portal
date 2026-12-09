"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "./supabase";

export type Member = { id: string; full_name: string; role: "rep" | "admin"; status: "active" | "archived" };

// Shared across pages so we only ask once per visit.
let cache: Map<string, Member> | null = null;
let inflight: Promise<Map<string, Member>> | null = null;

export function loadMembers(force = false): Promise<Map<string, Member>> {
  if (cache && !force) return Promise.resolve(cache);
  if (inflight && !force) return inflight;
  const sb = getSupabase();
  if (!sb) return Promise.resolve(new Map());
  inflight = Promise.resolve(sb.rpc("get_members")).then(({ data }) => {
    cache = new Map(((data as Member[]) ?? []).map((m) => [m.id, m]));
    inflight = null;
    return cache;
  });
  return inflight;
}

/** Everyone on the team (names only). Re-fetches if asked about someone new. */
export function useMembers(enabled = true) {
  const [members, setMembers] = useState<Map<string, Member>>(() => cache ?? new Map());
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadMembers().then((m) => alive && setMembers(m));
    return () => {
      alive = false;
    };
  }, [enabled]);
  const refresh = () => loadMembers(true).then(setMembers);
  return { members, refresh };
}

export const activeReps = (m: Map<string, Member>) =>
  [...m.values()].filter((x) => x.role === "rep" && x.status === "active");
