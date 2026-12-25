"use client";

import Link from "next/link";
import { memo } from "react";
import { toggleWatchlist } from "@/lib/storage";
import { useUi } from "./UiProvider";

function MovieCard({ item, preferredLang = "", selected = false }) {
  const { notify, openPreview, isSaved } = useUi();

  if (!item) return null;

  const mediaType = item?.media_type === "tv" ? "tv" : "movie";
  const saved = isSaved(mediaType, item.id);
  const langQuery = preferredLang ? `?lang=${encodeURIComponent(preferredLang)}` : "";
  const href = `/watch/${mediaType}/${item.id}${langQuery}`;
  const rating = Number(item.rating || 0);
  const isHindiOrig = item.original_language === "hi";
  const isHindiDub = !isHindiOrig && Boolean(item.hindi_dubbed);

  const langs =
    Array.isArray(item.available_languages) && item.available_languages.length > 0
      ? item.available_languages
      : Array.isArray(item.audio_tags) && item.audio_tags.length > 0
      ? item.audio_tags
      : item.language_name
      ? [item.language_name]
      : [];

  const shortGenre = item.primary_genre
    ? item.primary_genre.split("&")[0].trim()
    : "";

  function handleQuickBookmark(e) {
    e.preventDefault();
    e.stopPropagation();
    const next = toggleWatchlist(item);
    notify(
      next ? `Saved "${item.title}" to Watchlist` : `Removed "${item.title}" from Watchlist`,
      next ? "success" : "info"
    );
  }

  function handleQuickPreview(e) {
    e.preventDefault();
    e.stopPropagation();
    openPreview(item);
  }

  return (
    <Link
      href={href}
      prefetch={false}
      data-selected={selected ? "true" : undefined}
      className="poster-card group h-full"
    >
      <div className="poster-shell">
        {item.poster_url ? (
          <img
            src={item.poster_url}
            alt={item.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-sm text-[var(--muted)] p-4 text-center">
            {item.title}
          </div>
        )}

        {/* Quiet hover action bar (desktop only) */}
        <div className="hidden sm:flex absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-[rgba(7,9,13,0.92)] via-[rgba(7,9,13,0.55)] to-transparent items-center justify-between gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <span className="text-[12.5px] font-semibold text-[var(--text)]">Watch</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleQuickPreview}
              aria-label={`Preview ${item.title}`}
              title="Preview"
              className="w-7 h-7 rounded-full border border-white/25 bg-[rgba(7,9,13,0.72)] text-[var(--text)] hover:border-white text-[12px] font-semibold flex items-center justify-center transition"
            >
              i
            </button>
            <button
              type="button"
              onClick={handleQuickBookmark}
              aria-label={saved ? "Remove from Watchlist" : "Add to Watchlist"}
              title={saved ? "Saved" : "Watchlist"}
              className={`w-7 h-7 rounded-full border text-[13px] font-semibold flex items-center justify-center transition ${
                saved
                  ? "bg-[var(--text)] border-[var(--text)] text-[var(--bg)]"
                  : "border-white/25 bg-[rgba(7,9,13,0.72)] text-[var(--text)] hover:border-white"
              }`}
            >
              {saved ? "✓" : "+"}
            </button>
          </div>
        </div>
      </div>

      {/* Fixed-height single-line metadata so EVERY card stays exact same height */}
      <div className="pt-1.5 sm:pt-3 space-y-0.5">
        <h3 className="card-title truncate">{item.title}</h3>

        <div className="flex items-center gap-x-1.5 sm:gap-x-2 text-[11px] sm:text-[13px] text-[var(--muted)] leading-snug whitespace-nowrap overflow-hidden">
          {rating > 0 && (
            <span className="shrink-0 accent-transition" style={{ color: "var(--accent)" }}>
              ★ {rating.toFixed(1)}
            </span>
          )}
          {item.year && <span className="shrink-0">{item.year}</span>}
          {shortGenre && <span className="hidden sm:inline truncate">{shortGenre}</span>}
        </div>

        {(isHindiOrig || isHindiDub || langs.length > 0) && (
          <div className="hidden sm:block text-[12px] text-[var(--muted)] truncate">
            {isHindiOrig
              ? "Hindi"
              : isHindiDub
              ? ["Hindi Dub", ...langs.filter((l) => !l.toLowerCase().includes("hindi"))].slice(0, 2).join(" · ")
              : langs.slice(0, 2).join(" · ")}
          </div>
        )}
      </div>
    </Link>
  );
}

export default memo(MovieCard);
