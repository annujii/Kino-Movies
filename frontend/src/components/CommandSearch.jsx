"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/constants";
import { parseSmartQuery } from "@/lib/smartSearch";

const QUICK_SEARCHES = [
  "dark hindi thriller",
  "best korean series",
  "funny space movie",
  "Avengers",
  "Dune",
  "2025 action",
  "horror",
];

export default function CommandSearch({ open, onClose }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);
  const cacheRef = useRef(new Map());

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    } else {
      setQuery("");
      setResults([]);
      setActiveIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    if (cacheRef.current.has(cacheKey)) {
      setResults(cacheRef.current.get(cacheKey));
      setActiveIdx(0);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      // Progressive fast search: render TMDB results IMMEDIATELY without waiting on slower AniList!
      let tmdbDone = [];
      let animeDone = [];

      const tmdbPromise = fetch(`${API_BASE}/api/catalog?q=${encodeURIComponent(trimmed)}&page=1`, {
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          tmdbDone = (data?.items || [])
            .slice(0, 6)
            .map((x) => ({ ...x, href: `/watch/${x.media_type}/${x.id}` }));
          if (!controller.signal.aborted) {
            const combined = [...tmdbDone, ...animeDone];
            setResults(combined);
            setActiveIdx(0);
          }
        })
        .catch(() => {});

      const animePromise = fetch(
        `${API_BASE}/api/anime/catalog?q=${encodeURIComponent(trimmed)}&page=1&per_page=4`,
        { signal: controller.signal }
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          animeDone = (data?.items || []).slice(0, 4).map((a) => ({
            ...a,
            media_type: "anime",
            href: `/anime/${a.id}`,
          }));
          if (!controller.signal.aborted) {
            setResults([...tmdbDone, ...animeDone]);
          }
        })
        .catch(() => {});

      Promise.allSettled([tmdbPromise, animePromise]).then(() => {
        if (!controller.signal.aborted) {
          const finalList = [...tmdbDone, ...animeDone];
          if (finalList.length > 0) cacheRef.current.set(cacheKey, finalList);
          setLoading(false);
        }
      });
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  if (!open) return null;
  const smartMatch = parseSmartQuery(query);

  function handleKeyDown(e) {
    if (e.key === "Escape") {
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(Math.max(0, results.length - 1), i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      if (results[activeIdx]) {
        e.preventDefault();
        const chosen = results[activeIdx];
        onClose();
        router.push(chosen.href || `/watch/${chosen.media_type}/${chosen.id}`);
      } else if (query.trim()) {
        e.preventDefault();
        onClose();
        router.push(`/catalog?q=${encodeURIComponent(query.trim())}`);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-[115] bg-black/75 backdrop-blur-md flex items-start justify-center pt-[10vh] px-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Instant search"
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#0C0F15] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input row */}
        <div className="flex items-center gap-3 px-5 h-16 border-b border-[var(--line)]">
          <svg
            className="w-5 h-5 text-[var(--muted)] shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search movies, series, anime, or mood..."
            className="flex-1 bg-transparent text-[16px] text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
          />
          {loading && (
            <span
              className="w-4 h-4 rounded-full border-2 border-[var(--line)] animate-spin shrink-0"
              style={{ borderTopColor: "var(--accent)" }}
            />
          )}
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-block px-2.5 py-1 rounded-full border border-[var(--line)] text-[12px] text-[var(--muted)] hover:text-[var(--text)] transition"
          >
            Esc
          </button>
        </div>

        {/* Content */}
        <div className="max-h-[60vh] overflow-y-auto p-4 custom-scroll">
          {smartMatch && (
            <Link
              href={smartMatch.href}
              onClick={onClose}
              className="mb-3 flex items-center justify-between gap-4 px-4 py-3.5 rounded-xl border transition hover:bg-white/[0.04]"
              style={{ borderColor: "var(--accent)" }}
            >
              <div className="min-w-0">
                <div className="text-[12px] font-semibold" style={{ color: "var(--accent)" }}>
                  Smart match
                </div>
                <div className="text-[15px] font-semibold text-[var(--text)] truncate">
                  {smartMatch.summary}
                </div>
              </div>
              <span className="btn-primary !py-2 !px-4 !text-[13px] shrink-0">
                Explore
              </span>
            </Link>
          )}

          {query.trim().length < 2 ? (
            <div className="p-2 space-y-4">
              <div className="text-[13px] font-semibold text-[var(--muted)]">
                Popular searches
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_SEARCHES.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setQuery(tag)}
                    className="px-4 py-1.5 rounded-full text-[14px] border border-[var(--line)] text-[var(--text-2)] hover:border-white/45 hover:text-[var(--text)] transition"
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <p className="text-[13px] text-[var(--muted)] pt-1">
                Use arrow keys to navigate and Enter to open.
              </p>
            </div>
          ) : results.length === 0 && !loading ? (
            <div className="py-12 text-center space-y-2">
              <p className="font-serif text-[26px] text-[var(--text)]">No matches found</p>
              <p className="text-[14px] text-[var(--muted)]">
                Nothing matched &ldquo;{query}&rdquo;. Try a shorter keyword or genre.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {results.map((item, idx) => {
                const active = idx === activeIdx;
                return (
                  <Link
                    key={`${item.media_type}-${item.id}`}
                    href={item.href || `/watch/${item.media_type}/${item.id}`}
                    onClick={onClose}
                    onMouseEnter={() => setActiveIdx(idx)}
                    className={`flex items-center gap-4 py-3 px-2.5 transition ${
                      active ? "bg-white/[0.05] rounded-xl" : "hover:bg-white/[0.03] rounded-xl"
                    }`}
                  >
                    <div className="relative w-11 aspect-[2/3] rounded-[8px] overflow-hidden bg-[#11151d] shrink-0 flex items-center justify-center text-[11px] font-serif text-[var(--muted)]">
                      <span aria-hidden="true">{(item.title || "?").charAt(0)}</span>
                      {item.poster_url ? (
                        <img
                          src={item.poster_url}
                          alt={item.title}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-serif font-normal text-[22px] leading-tight text-[var(--text)] truncate">
                        {item.title}
                      </div>
                      <div className="flex items-center gap-2.5 text-[13px] text-[var(--muted)] mt-0.5">
                        <span>
                          {item.media_type === "anime"
                            ? "Anime"
                            : item.media_type === "tv"
                            ? "Series"
                            : "Movie"}
                        </span>
                        {item.year && <span>{item.year}</span>}
                        {item.primary_genre && <span>{item.primary_genre}</span>}
                        {Number(item.rating || 0) > 0 && (
                          <span style={{ color: "var(--accent)" }}>
                            ★ {Number(item.rating).toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[13px] font-semibold text-[var(--text-2)] px-2 shrink-0">
                      Open →
                    </span>
                  </Link>
                );
              })}

              {query.trim() && (
                <div className="pt-3">
                  <Link
                    href={`/catalog?q=${encodeURIComponent(query.trim())}`}
                    onClick={onClose}
                    className="btn-secondary w-full !py-2.5 !text-[14px]"
                  >
                    View all results for &ldquo;{query.trim()}&rdquo;
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
