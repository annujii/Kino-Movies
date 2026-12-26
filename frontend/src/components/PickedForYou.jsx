"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/constants";
import { getTopInterestSummary, hasPersonalizationConsent } from "@/lib/consent";
import { getTasteProfile } from "@/lib/taste";
import MovieCard from "./MovieCard";

const GENRE_SLUG_MAP = {
  action: "action",
  adventure: "adventure",
  animation: "animation",
  comedy: "comedy",
  crime: "crime",
  drama: "drama",
  fantasy: "fantasy",
  horror: "horror",
  mystery: "mystery",
  romance: "romance",
  "sci-fi": "science-fiction",
  "science fiction": "science-fiction",
  thriller: "thriller",
};

const LANG_SLUG_MAP = {
  hindi: "hindi",
  english: "english",
  tamil: "tamil",
  telugu: "telugu",
  malayalam: "malayalam",
  kannada: "kannada",
  korean: "korean",
  japanese: "japanese",
  spanish: "spanish",
  french: "french",
};

export default function PickedForYou() {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!hasPersonalizationConsent()) {
        if (active) {
          setItems([]);
          setMeta(null);
        }
        return;
      }

      const summary = getTopInterestSummary();
      const taste = getTasteProfile();
      const rawGenre = summary?.topGenre || taste?.topGenres?.[0]?.name || "";
      const rawLang = summary?.topLang || taste?.topLanguages?.[0]?.name || "";
      const genreSlug = GENRE_SLUG_MAP[rawGenre.toLowerCase()] || "";
      const langSlug = LANG_SLUG_MAP[rawLang.toLowerCase()] || "";

      if (!genreSlug && !langSlug) {
        if (active) {
          setItems([]);
          setMeta(null);
        }
        return;
      }

      const qs = new URLSearchParams({ page: "1" });
      if (genreSlug) qs.set("genre", genreSlug);
      if (langSlug) qs.set("language", langSlug);

      try {
        const res = await fetch(`${API_BASE}/api/catalog?${qs.toString()}`);
        if (!res.ok || !active) return;
        const data = await res.json();
        const list = (data?.items || []).slice(0, 12);
        if (active && list.length >= 3) {
          setItems(list);
          setMeta({
            label: [rawGenre, rawLang].filter(Boolean).join(" · "),
            href: langSlug
              ? `/language/${langSlug}`
              : genreSlug
              ? `/genre/${genreSlug}`
              : "/catalog",
          });
        }
      } catch {
        // silent fallback
      }
    }

    load();
    window.addEventListener("kino-consent-change", load);
    window.addEventListener("streamhub-storage", load);
    return () => {
      active = false;
      window.removeEventListener("kino-consent-change", load);
      window.removeEventListener("streamhub-storage", load);
    };
  }, []);

  if (!items.length || !meta) return null;

  return (
    <section aria-label="Picked for you" className="page-shell space-y-3 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="section-heading">Picked for you</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            Based on your interest cookies: <span className="text-[var(--accent)]">{meta.label}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/privacy"
            prefetch={false}
            className="text-[13px] text-[var(--muted)] hover:text-[var(--text)] transition-colors"
          >
            Cookie prefs
          </Link>
          <Link
            href={meta.href}
            prefetch={false}
            className="text-[14px] font-medium text-[var(--text-2)] hover:text-[var(--accent)] transition-colors"
          >
            See more →
          </Link>
        </div>
      </div>

      <div className="flex gap-2.5 sm:gap-4 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar pt-1.5 sm:pt-3 pb-1.5 sm:pb-2">
        {items.map((item) => (
          <div
            key={`pfy-${item.media_type}-${item.id}`}
            className="shrink-0 w-[28vw] sm:w-[172px] md:w-[190px] lg:w-[200px]"
          >
            <MovieCard item={item} />
          </div>
        ))}
      </div>
    </section>
  );
}
