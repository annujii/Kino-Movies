"use client";

import Link from "next/link";
import { useRef } from "react";

export default function TopTenStrip({ items = [] }) {
  const top = items.slice(0, 10);
  const railRef = useRef(null);
  if (top.length === 0) return null;

  function scrollRail(dir) {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * 640, behavior: "smooth" });
  }

  return (
    <section aria-label="Top 10" className="page-shell space-y-3 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="section-heading">Top 10 this week</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            Updates automatically with trending releases · click any title to play.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              aria-label="Scroll Top 10 left"
              className="w-9 h-9 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:border-white/45 hover:text-[var(--text)] transition flex items-center justify-center"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              aria-label="Scroll Top 10 right"
              className="w-9 h-9 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:border-white/45 hover:text-[var(--text)] transition flex items-center justify-center"
            >
              ›
            </button>
          </div>
          <Link
            href="/trending"
            className="text-[14px] font-semibold text-[var(--muted)] hover:text-[var(--text)] transition whitespace-nowrap"
          >
            Full chart →
          </Link>
        </div>
      </div>

      {/* Extra top padding so hover lift (-8px) never clips poster border; fixed width locks size during scroll */}
      <div
        ref={railRef}
        className="flex gap-2.5 sm:gap-4 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar pt-1.5 sm:pt-3 pb-1.5 sm:pb-2 scroll-smooth"
      >
        {top.map((item, idx) => (
          <Link
            key={`${item.media_type}-${item.id}`}
            href={`/watch/${item.media_type}/${item.id}`}
            prefetch={false}
            className="poster-card shrink-0 w-[28vw] sm:w-[172px] md:w-[190px] lg:w-[200px] group"
          >
            <div className="poster-shell relative w-full aspect-[2/3]">
              {item.poster_url ? (
                <img
                  src={item.poster_url}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : null}
              <div className="hidden sm:flex absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity duration-300 items-center justify-center">
                <span className="w-11 h-11 rounded-full bg-[var(--text)] text-[var(--bg)] flex items-center justify-center scale-75 group-hover:scale-100 transition-transform duration-300 ease-out">
                  <svg className="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z" />
                  </svg>
                </span>
              </div>
            </div>

            <div className="pt-1.5 sm:pt-3 space-y-0.5 sm:space-y-1">
              <div className="flex items-baseline gap-1.5 sm:gap-2">
                <span
                  className="font-serif text-[16px] sm:text-[26px] leading-none shrink-0 accent-transition"
                  style={{
                    color:
                      idx === 0
                        ? "#FFC46B"
                        : idx === 1
                        ? "#8EF0B8"
                        : idx === 2
                        ? "#B6A6FF"
                        : "var(--muted)",
                  }}
                >
                  {idx + 1}
                </span>
                <span className="card-title truncate">{item.title}</span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-[13.5px] text-[var(--muted)] pl-0 sm:pl-5 truncate leading-snug">
                {Number(item.rating || 0) > 0 && (
                  <span className="accent-transition" style={{ color: "var(--accent)" }}>
                    ★ {Number(item.rating).toFixed(1)}
                  </span>
                )}
                {item.year && <span>{item.year}</span>}
                <span className="hidden sm:inline">{item.media_type === "tv" ? "Series" : "Movie"}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
