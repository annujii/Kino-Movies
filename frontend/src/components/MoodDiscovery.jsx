"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { API_BASE } from "@/lib/constants";
import MovieCard from "./MovieCard";
import { useUi } from "./UiProvider";

const MOODS = [
  { key: "hindi", label: "Hindi Hits", query: "/api/catalog?language=hindi&page=1", href: "/language/hindi" },
  { key: "hindi_tv", label: "Hindi Series", query: "/api/catalog?language=hindi&media_type=tv&page=1", href: "/language/hindi" },
  { key: "trending", label: "Abhi Trending", query: "/api/catalog?category=trending&page=1", href: "/trending" },
  { key: "latest", label: "Naye Releases", query: "/api/latest?page=1", href: "/latest" },
  { key: "action", label: "Action", query: "/api/catalog?genre=action&page=1", href: "/genre/action" },
  { key: "thriller", label: "Thriller", query: "/api/catalog?genre=thriller&page=1", href: "/genre/thriller" },
  { key: "comedy", label: "Comedy", query: "/api/catalog?genre=comedy&page=1", href: "/genre/comedy" },
  { key: "scifi", label: "Sci-Fi", query: "/api/catalog?genre=science-fiction&page=1", href: "/genre/science-fiction" },
  { key: "korean", label: "Korean", query: "/api/catalog?language=korean&page=1", href: "/language/korean" },
  { key: "top", label: "Top Rated", query: "/api/catalog?category=top_rated&page=1", href: "/catalog?category=top_rated" },
];

export default function MoodDiscovery({ initialItems = [], initialKey = "hindi" }) {
  const router = useRouter();
  const { notify } = useUi();
  const [activeKey, setActiveKey] = useState(initialKey);
  const [items, setItems] = useState(initialItems);
  const [loading, setLoading] = useState(false);
  const cacheRef = useRef(new Map([[initialKey, initialItems]]));

  const activeMood = MOODS.find((m) => m.key === activeKey) || MOODS[0];

  async function selectMood(mood) {
    setActiveKey(mood.key);
    if (cacheRef.current.has(mood.key)) {
      setItems(cacheRef.current.get(mood.key));
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}${mood.query}`);
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      const fetched = data.items || [];
      cacheRef.current.set(mood.key, fetched);
      setItems(fetched);
    } catch {
      notify("Could not switch category right now.", "info");
    } finally {
      setLoading(false);
    }
  }

  function handleSurpriseMe() {
    const pool = items.length > 0 ? items : initialItems;
    if (!pool || pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    notify(`Surprise pick: ${pick.title}`, "success");
    router.push(`/watch/${pick.media_type}/${pick.id}`);
  }

  return (
    <section className="page-shell space-y-4 sm:space-y-8 pt-6 sm:pt-12 border-t border-[var(--line)]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="space-y-2">
          <h2 className="section-heading">Kya dekhein aaj raat?</h2>
          <p className="text-[16px] text-[var(--muted)]">
            Pick a mood or let us choose a random title for you.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleSurpriseMe} className="btn-primary">
            Surprise me
          </button>
          <Link href={activeMood.href} className="btn-secondary">
            View all
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {MOODS.map((mood) => {
          const active = mood.key === activeKey;
          return (
            <button
              key={mood.key}
              type="button"
              onClick={() => selectMood(mood)}
              className={`shrink-0 px-4 py-2 rounded-full text-[14px] font-semibold border transition ${
                active
                  ? "bg-[var(--text)] border-[var(--text)] text-[var(--bg)]"
                  : "border-[var(--line)] text-[var(--text-2)] hover:border-white/40 hover:text-[var(--text)]"
              }`}
            >
              {mood.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-x-4 sm:gap-y-7">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className={`space-y-2 sm:space-y-3 ${i >= 9 ? "hidden sm:block" : ""}`}>
              <div className="aspect-[2/3] w-full rounded-[10px] sm:rounded-[14px] skeleton-shimmer" />
              <div className="h-4 sm:h-5 w-3/4 rounded skeleton-shimmer" />
              <div className="h-3 sm:h-3.5 w-1/2 rounded skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-x-4 sm:gap-y-7 animate-fade-in">
          {items.slice(0, 12).map((item, i) => (
            <div
              key={`${activeKey}-${item.media_type}-${item.id}`}
              className={i >= 9 ? "hidden sm:block" : ""}
            >
              <MovieCard
                item={item}
                preferredLang={activeKey.startsWith("hindi") ? "hindi" : activeKey === "korean" ? "korean" : ""}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
