"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getWatchlist, isInWatchlist, toggleWatchlist } from "@/lib/storage";
import { getTasteProfile } from "@/lib/taste";
import CookieBanner from "./CookieBanner";

export const SPOTLIGHT_ACCENTS = [
  "#FFC46B",
  "#8EF0B8",
  "#F6DA85",
  "#B6A6FF",
  "#FF8A7A",
];

const UiContext = createContext({
  notify: () => {},
  openPreview: () => {},
  openSearch: () => {},
  accent: SPOTLIGHT_ACCENTS[0],
  setAccent: () => {},
  watchlistKeys: new Set(),
  topGenreNames: new Set(),
  isSaved: () => false,
});

export function useUi() {
  return useContext(UiContext);
}

function ScrollProgress() {
  const barRef = useRef(null);

  useEffect(() => {
    let rafId = 0;
    function update() {
      rafId = 0;
      const el = document.documentElement;
      const total = el.scrollHeight - el.clientHeight;
      const ratio = total > 0 ? Math.min(1, Math.max(0, el.scrollTop / total)) : 0;
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${ratio})`;
        barRef.current.style.opacity = ratio > 0.005 ? "1" : "0";
      }
    }
    function onScroll() {
      if (!rafId) rafId = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="fixed top-0 inset-x-0 h-[3px] z-[120] pointer-events-none">
      <div
        ref={barRef}
        className="h-full w-full accent-flow origin-left"
        style={{ transform: "scaleX(0)", opacity: 0, willChange: "transform" }}
      />
    </div>
  );
}

function QuickPreviewModal({ item, onClose, notify }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!item) return;
    setSaved(isInWatchlist(item.media_type, item.id));
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [item, onClose]);

  if (!item) return null;
  const mediaType = item.media_type === "tv" ? "tv" : "movie";
  const href = `/watch/${mediaType}/${item.id}`;
  const backdrop = item.backdrop_hd || item.backdrop_url || item.poster_hd || item.poster_url;

  function handleBookmark() {
    const next = toggleWatchlist(item);
    setSaved(next);
    notify(
      next ? `Added "${item.title}" to Watchlist` : `Removed "${item.title}" from Watchlist`,
      next ? "success" : "info"
    );
  }

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Quick preview for ${item.title}`}
    >
      <div
        className="relative w-full max-w-2xl rounded-2xl overflow-hidden border border-[var(--line)] bg-[#0C0F15]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-[rgba(7,9,13,0.7)] border border-white/20 text-[var(--text)] hover:border-white transition flex items-center justify-center text-xl leading-none"
        >
          ×
        </button>

        {/* Backdrop header */}
        <div className="relative h-60 sm:h-72 bg-[#11151d]">
          {backdrop && (
            <img src={backdrop} alt={item.title} className="w-full h-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0C0F15] via-[#0C0F15]/45 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 flex items-end gap-5">
            {item.poster_url && (
              <img
                src={item.poster_url}
                alt={item.title}
                className="hidden sm:block w-24 aspect-[2/3] rounded-[14px] object-cover border border-white/15 shrink-0"
              />
            )}
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--text-2)]">
                {Number(item.rating || 0) > 0 && (
                  <span style={{ color: "var(--accent)" }}>
                    ★ {Number(item.rating).toFixed(1)}
                  </span>
                )}
                <span>{mediaType === "tv" ? "Series" : "Movie"}</span>
                {item.year && <span>{item.year}</span>}
                {item.language_name && <span className="text-[var(--muted)]">{item.language_name}</span>}
              </div>
              <h3 className="font-serif font-normal text-[32px] sm:text-[38px] leading-[1.02] text-[var(--text)] line-clamp-2">
                {item.title}
              </h3>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7 space-y-5">
          {item.genres && item.genres.length > 0 && (
            <p className="text-sm text-[var(--muted)]">
              {item.genres.slice(0, 5).join(" · ")}
            </p>
          )}

          <p className="text-[16px] text-[var(--text-2)] leading-[1.7] line-clamp-4">
            {item.overview || "Open the detail page for full synopsis, cast, trailer, and multi-server streaming."}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href={href} onClick={onClose} className="btn-primary">
              Watch now
            </Link>
            <button type="button" onClick={handleBookmark} className="btn-secondary">
              {saved ? "Saved in Watchlist" : "+ Watchlist"}
            </button>
            <Link
              href={`${href}#details`}
              onClick={onClose}
              className="text-sm font-semibold text-[var(--muted)] hover:text-[var(--text)] px-3 py-2 transition"
            >
              Full details
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [previewItem, setPreviewItem] = useState(null);
  const [accent, setAccentState] = useState(SPOTLIGHT_ACCENTS[0]);
  const [watchlistKeys, setWatchlistKeys] = useState(() => new Set());
  const [topGenreNames, setTopGenreNames] = useState(() => new Set());

  // Centralized single localStorage read (eliminates ~750 JSON.parse calls across 250 cards!)
  useEffect(() => {
    function syncStorage() {
      try {
        const wl = getWatchlist();
        setWatchlistKeys(new Set(wl.map((x) => `${x.media_type === "tv" ? "tv" : "movie"}:${x.id}`)));
        const prof = getTasteProfile();
        setTopGenreNames(
          new Set((prof?.topGenres || []).slice(0, 3).map((g) => String(g.name || "").toLowerCase()))
        );
      } catch {
        // ignore storage errors
      }
    }
    syncStorage();
    window.addEventListener("streamhub-storage", syncStorage);
    return () => window.removeEventListener("streamhub-storage", syncStorage);
  }, []);

  const isSaved = useCallback(
    (mediaType, id) => watchlistKeys.has(`${mediaType === "tv" ? "tv" : "movie"}:${id}`),
    [watchlistKeys]
  );

  const setAccent = useCallback((color) => {
    if (!color || typeof color !== "string") return;
    setAccentState(color);
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--accent", color);
    }
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty("--accent", accent);
  }, [accent]);

  const notify = useCallback((message, type = "success") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const openPreview = useCallback((item) => {
    setPreviewItem(item);
  }, []);

  const openSearch = useCallback(() => {
    window.dispatchEvent(new CustomEvent("streamhub-open-search"));
  }, []);

  return (
    <UiContext.Provider
      value={{ notify, openPreview, openSearch, accent, setAccent, watchlistKeys, topGenreNames, isSaved }}
    >
      <ScrollProgress />
      {children}

      <QuickPreviewModal
        item={previewItem}
        onClose={() => setPreviewItem(null)}
        notify={notify}
      />

      <CookieBanner />

      {/* Quiet toast stack — positioned below navbar so it never overlaps CookieBanner */}
      <div
        className="fixed top-[84px] inset-x-4 sm:left-auto sm:right-6 sm:max-w-sm z-[130] flex flex-col items-center sm:items-end gap-2 pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="px-4 py-2.5 rounded-full text-sm font-semibold border border-white/15 bg-[rgba(7,9,13,0.92)] backdrop-blur-md text-[var(--text)] shadow-xl animate-fade-in"
            style={t.type === "success" ? { borderColor: "var(--accent)" } : undefined}
          >
            {t.message}
          </div>
        ))}
      </div>
    </UiContext.Provider>
  );
}
