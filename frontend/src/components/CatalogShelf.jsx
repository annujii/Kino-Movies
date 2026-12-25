"use client";

import Link from "next/link";
import { useRef } from "react";
import AnimeCard from "./AnimeCard";
import MovieCard from "./MovieCard";

export default function CatalogShelf({
  title,
  subtitle = "",
  items = [],
  href = "",
  linkLabel = "View all →",
  kind = "media",
  preferredLang = "",
  limit = 12,
}) {
  const railRef = useRef(null);
  const list = Array.isArray(items) ? items.slice(0, limit) : [];
  if (list.length === 0) return null;

  function scrollRail(dir) {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * 680, behavior: "smooth" });
  }

  return (
    <section className="page-shell space-y-3 sm:space-y-5 pt-6 sm:pt-12 border-t border-[var(--line)]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="section-heading">{title}</h2>
          {subtitle && (
            <p className="text-[14.5px] text-[var(--muted)]">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              aria-label={`Scroll ${title} left`}
              className="w-9 h-9 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:border-white/45 hover:text-[var(--text)] transition flex items-center justify-center"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              aria-label={`Scroll ${title} right`}
              className="w-9 h-9 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:border-white/45 hover:text-[var(--text)] transition flex items-center justify-center"
            >
              ›
            </button>
          </div>

          {href && (
            <Link
              href={href}
              className="text-[14px] font-semibold text-[var(--muted)] hover:text-[var(--text)] transition whitespace-nowrap"
            >
              {linkLabel}
            </Link>
          )}
        </div>
      </div>

      {/* Fixed-width horizontal rail with top breathing room so hover lift never clips border or resizes posters */}
      <div
        ref={railRef}
        className="flex gap-2.5 sm:gap-4 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar pt-1.5 sm:pt-3 pb-1.5 sm:pb-2 scroll-smooth"
      >
        {list.map((item) => (
          <div
            key={`${kind}-${item.media_type || "anime"}-${item.id}`}
            className="shrink-0 w-[28vw] sm:w-[172px] md:w-[190px] lg:w-[200px]"
          >
            {kind === "anime" ? (
              <AnimeCard item={item} />
            ) : (
              <MovieCard item={item} preferredLang={preferredLang} />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
