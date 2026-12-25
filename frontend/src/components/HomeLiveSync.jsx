"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { API_BASE } from "@/lib/constants";

export default function HomeLiveSync({ initialLastSync = null }) {
  const router = useRouter();
  const lastSyncRef = useRef(initialLastSync);

  useEffect(() => {
    let active = true;

    async function checkSync() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`${API_BASE}/api/sync/status`, { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        const nextSync = data?.last_sync_at || null;
        if (nextSync && lastSyncRef.current && nextSync > lastSyncRef.current) {
          lastSyncRef.current = nextSync;
          router.refresh();
          return;
        }
        if (nextSync && !lastSyncRef.current) {
          lastSyncRef.current = nextSync;
        }
      } catch {
        // ignore transient network errors
      }
    }

    const pollTimer = setInterval(checkSync, 300000); // 5 min status check (lightweight RAM read)
    // Gentle safety refresh every 15 min so rankings update without hammering SSR
    const periodicTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, 900000);

    return () => {
      active = false;
      clearInterval(pollTimer);
      clearInterval(periodicTimer);
    };
  }, [router]);

  return null;
}
