"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  LANGUAGES,
  POPULAR_GENRES,
  SORT_OPTIONS_MOVIE,
  SORT_OPTIONS_TV,
  getRecentYears,
} from "@/lib/constants";

export default function FilterBar({
  basePath = "/catalog",
  initial = {},
  genres = [],
  showTypeToggle = true,
  hideLanguage = false,
  hideGenre = false,
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initial.q || "");
  const years = getRecentYears(26);
  const genreOptions =
    genres && genres.length > 0
      ? genres.map((g) => ({ slug: g.slug, label: g.name }))
      : POPULAR_GENRES;

  const activeType = initial.type || initial.media_type || "all";
  const sortOptions = activeType === "tv" ? SORT_OPTIONS_TV : SORT_OPTIONS_MOVIE;

  function apply(updates) {
    const next = {
      q: initial.q || "",
      type: activeType,
      language: initial.language || "",
      genre: initial.genre || "",
      year: initial.year || "",
      sort_by: initial.sort_by || "",
      category: initial.category || "",
      ...updates,
    };

    const qs = new URLSearchParams();
    Object.entries(next).forEach(([k, v]) => {
      if (!v || v === "all") return;
      if (k === "type" && !showTypeToggle) return;
      if (k === "language" && hideLanguage) return;
      if (k === "genre" && hideGenre) return;
      qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    router.push(`${basePath}${suffix}`);
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    apply({ q: search.trim() });
  }

  const hasAnyFilter = Boolean(
    initial.q ||
      (showTypeToggle && activeType !== "all") ||
      (!hideLanguage && initial.language) ||
      (!hideGenre && initial.genre) ||
      initial.year ||
      initial.sort_by
  );

  const selectClass =
    "h-10 px-4 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[14px] text-[var(--text-2)] hover:border-white/35 focus:outline-none focus:border-[var(--accent)] transition";

  return (
    <div className="py-5 border-t border-b border-[var(--line)] space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {showTypeToggle && (
          <div className="flex flex-wrap items-center gap-2">
            {[
              { value: "all", label: "All titles" },
              { value: "movie", label: "Movies" },
              { value: "tv", label: "Series" },
            ].map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => apply({ type: tab.value, category: "" })}
                className={`px-4 py-2 rounded-full text-[14px] font-semibold border transition ${
                  activeType === tab.value
                    ? "bg-[var(--text)] border-[var(--text)] text-[var(--bg)]"
                    : "border-[var(--line)] text-[var(--text-2)] hover:border-white/40 hover:text-[var(--text)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 lg:max-w-sm">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by keyword"
            className="flex-1 h-10 px-4 rounded-full bg-transparent border border-[var(--line)] text-[14px] text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button type="submit" className="btn-secondary !py-2.5 !px-5 !text-[14px]">
            Filter
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {!hideLanguage && (
          <select
            aria-label="Filter by language"
            value={initial.language || ""}
            onChange={(e) => apply({ language: e.target.value, category: "" })}
            className={selectClass}
          >
            <option value="">All languages</option>
            {LANGUAGES.map((l) => (
              <option key={l.slug} value={l.slug}>
                {l.label}
              </option>
            ))}
          </select>
        )}

        {!hideGenre && (
          <select
            aria-label="Filter by genre"
            value={initial.genre || ""}
            onChange={(e) => apply({ genre: e.target.value, category: "" })}
            className={selectClass}
          >
            <option value="">All genres</option>
            {genreOptions.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.label}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by year"
          value={initial.year || ""}
          onChange={(e) => apply({ year: e.target.value, category: "" })}
          className={selectClass}
        >
          <option value="">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort results"
          value={initial.sort_by || ""}
          onChange={(e) => apply({ sort_by: e.target.value })}
          className={selectClass}
        >
          <option value="">Default sort</option>
          {sortOptions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        {hasAnyFilter && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              router.push(basePath);
            }}
            className="h-10 px-4 rounded-full text-[14px] font-semibold text-[var(--muted)] hover:text-[var(--text)] transition"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
