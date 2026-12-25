"use client";

import { useEffect, useState } from "react";
import { isInWatchlist, toggleWatchlist } from "@/lib/storage";

export default function WatchlistButton({ item }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(isInWatchlist(item.media_type, item.id));
    function sync() {
      setSaved(isInWatchlist(item.media_type, item.id));
    }
    window.addEventListener("streamhub-storage", sync);
    return () => window.removeEventListener("streamhub-storage", sync);
  }, [item.media_type, item.id]);

  function handleClick() {
    const next = toggleWatchlist(item);
    setSaved(next);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={saved ? "btn-primary !py-2.5 !px-5 !text-[14px]" : "btn-secondary !py-2.5 !px-5 !text-[14px]"}
    >
      {saved ? "✓ In Watchlist" : "+ Watchlist"}
    </button>
  );
}
