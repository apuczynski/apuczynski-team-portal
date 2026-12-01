"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { Loading, NotConfigured } from "@/components/Shell";

/** Sends people to the right place: login, rep portal, or admin. */
export default function Home() {
  const router = useRouter();
  const { loading, configured, user, profile } = useAuth();

  useEffect(() => {
    if (loading || !configured) return;
    if (!user) router.replace("/login");
    else router.replace(profile?.role === "admin" ? "/admin" : "/portal");
  }, [loading, configured, user, profile, router]);

  if (!configured) return <NotConfigured />;
  return <Loading />;
}
