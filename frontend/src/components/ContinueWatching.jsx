"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { clearHistory, getHistory, removeFromHistory } from "@/lib/storage";

export default function ContinueWatching() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(getHistory());
    function sync() {
      setItems(getHistory());
    }
    window.addEventListener("streamhub-storage", sync);
    return () => window.removeEventListener("streamhub-storage", sync);
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="page-shell space-y-3 sm:space-y-8 pt-6 sm:pt-12 border-t border-[var(--line)]">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="section-heading">Continue watching</h2>
          <p className="text-[15px] text-[var(--muted)]">{items.length} recent</p>
        </div>
        <button
          type="button"
          onClick={() => clearHistory()}
          className="text-[14px] font-semibold text-[var(--muted)] hover:text-[var(--text)] transition"
        >
          Clear all
        </button>
      </div>

      <div className="flex gap-2.5 sm:gap-4 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar pt-1 pb-1.5 sm:pb-2">
        {items.slice(0, 8).map((item) => {
          const href =
            item.media_type === "tv"
              ? `/watch/tv/${item.id}?s=${item.season || 1}&e=${item.episode || 1}`
              : `/watch/movie/${item.id}`;
          return (
            <div key={`${item.media_type}-${item.id}`} className="relative shrink-0 w-[28vw] sm:w-[172px] md:w-[190px] lg:w-[200px] group">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  removeFromHistory(item.media_type, item.id);
                }}
                aria-label={`Remove ${item.title}`}
                className="absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-full bg-[rgba(7,9,13,0.75)] border border-white/20 text-[var(--text)] opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-sm leading-none"
              >
                ×
              </button>
              <Link href={href} className="poster-card block">
                <div className="poster-shell">
                  {item.poster_url ? (
                    <img src={item.poster_url} alt={item.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-sm text-[var(--muted)] p-3 text-center">
                      {item.title}
                    </div>
                  )}
                </div>
                <div className="pt-1.5 sm:pt-3 space-y-0.5">
                  <div className="card-title line-clamp-1">{item.title}</div>
                  <div className="text-[11px] sm:text-[14px] text-[var(--muted)] truncate">
                    {item.media_type === "tv"
                      ? `S${item.season || 1} · E${item.episode || 1}`
                      : "Resume"}
                  </div>
                </div>
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
