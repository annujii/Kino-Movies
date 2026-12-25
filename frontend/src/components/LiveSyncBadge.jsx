"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/constants";
import { useUi } from "./UiProvider";

function formatAgo(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return "just now";
  const s = Math.max(0, Number(seconds));
  if (s < 45) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function LiveSyncBadge({ initialStatus = null, compact = false }) {
  const router = useRouter();
  const { notify } = useUi();
  const [status, setStatus] = useState(initialStatus);
  const [syncing, setSyncing] = useState(false);
  const lastSyncRef = useRef(initialStatus?.last_sync_at || null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/sync/status`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setStatus(data);
      if (data?.last_sync_at && lastSyncRef.current && data.last_sync_at > lastSyncRef.current) {
        const added = Number(data.new_titles_last_sync || 0);
        if (added > 0) {
          notify(`Auto-synced ${added} fresh release${added === 1 ? "" : "s"}`, "success");
        }
        router.refresh();
      }
      if (data?.last_sync_at) {
        lastSyncRef.current = data.last_sync_at;
      }
    } catch {
      // keep previous status silently
    }
  }, [router, notify]);

  useEffect(() => {
    loadStatus();
    const timer = setInterval(loadStatus, 300000); // 5 min status refresh
    return () => clearInterval(timer);
  }, [loadStatus]);

  async function handleRefreshNow() {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await fetch(`${API_BASE}/api/sync/now`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
        if (data.triggered) {
          lastSyncRef.current = data.last_sync_at || lastSyncRef.current;
          notify("Catalog synced", "success");
          router.refresh();
        }
      } else if (res.status === 401) {
        // Manual sync requires admin token; refresh latest cached status cleanly
        await loadStatus();
        notify("Auto-sync runs automatically in the background.", "info");
      }
    } catch {
      // ignore transient error
    } finally {
      setSyncing(false);
    }
  }

  const isHealthy = status?.status === "healthy" || status?.status === "idle";
  const isBusy = syncing || status?.status === "syncing";
  const minsInterval = Math.max(1, Math.round((status?.interval_seconds || 1800) / 60));
  const agoText = status?.last_sync_at ? formatAgo(status?.seconds_ago) : "starting";
  const newToday = Number(status?.new_titles_today || 0);

  return (
    <button
      type="button"
      onClick={handleRefreshNow}
      disabled={isBusy}
      title={`Auto-syncs every ${minsInterval} min. Click to sync now.`}
      className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-full border border-[var(--line)] hover:border-white/40 transition ${
        compact ? "px-3.5 py-1.5 text-[13px]" : "px-4 py-2 text-[14px]"
      } text-[var(--text-2)] ${isBusy ? "opacity-75 cursor-wait" : ""}`}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0 accent-transition"
        style={{ backgroundColor: isHealthy || isBusy ? "var(--accent)" : "#FF8A7A" }}
      />
      <span className="font-semibold text-[var(--text)]">
        {isBusy ? "Syncing..." : `Auto-sync · ${minsInterval}m`}
      </span>
      <span className="text-[var(--muted)]">{agoText}</span>
      {newToday > 0 && (
        <span className="font-semibold accent-transition" style={{ color: "var(--accent)" }}>
          +{newToday}
        </span>
      )}
    </button>
  );
}
