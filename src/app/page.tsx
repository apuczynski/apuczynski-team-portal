"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { Loading, NotConfigured } from "@/components/Shell";

/** Sends people to the right place: login or the hub home. */
export default function Home() {
  const router = useRouter();
  const { loading, configured, user } = useAuth();

  useEffect(() => {
    if (loading || !configured) return;
    router.replace(user ? "/home" : "/login");
  }, [loading, configured, user, router]);

  if (!configured) return <NotConfigured />;
  return <Loading />;
}
