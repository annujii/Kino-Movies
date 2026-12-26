"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  clearHistory,
  getHistory,
  getWatchlist,
  removeFromHistory,
  toggleWatchlist,
} from "@/lib/storage";
import { getTasteProfile } from "@/lib/taste";
import { useUi } from "./UiProvider";

export default function WatchlistView() {
  const { notify } = useUi();
  const [tab, setTab] = useState("watchlist");
  const [watchlist, setWatchlist] = useState([]);
  const [history, setHistory] = useState([]);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    function sync() {
      setWatchlist(getWatchlist());
      setHistory(getHistory());
      setProfile(getTasteProfile());
    }
    sync();
    window.addEventListener("streamhub-storage", sync);
    return () => window.removeEventListener("streamhub-storage", sync);
  }, []);

  function handleExport() {
    try {
      const payload = JSON.stringify({
        app: "KINOMOVIES",
        exported_at: new Date().toISOString(),
        watchlist,
        history,
      });
      navigator.clipboard.writeText(payload);
      notify("Watchlist backup copied to clipboard.", "success");
    } catch {
      notify("Could not copy backup.", "info");
    }
  }

  function handleImport() {
    const raw = window.prompt("Paste your KINOMOVIES backup JSON here:");
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.watchlist)) {
        window.localStorage.setItem(
          "streamhub_watchlist_v1",
          JSON.stringify(parsed.watchlist.slice(0, 100))
        );
      }
      if (Array.isArray(parsed.history)) {
        window.localStorage.setItem(
          "streamhub_history_v1",
          JSON.stringify(parsed.history.slice(0, 20))
        );
      }
      window.dispatchEvent(new Event("streamhub-storage"));
      notify("Watchlist and history imported.", "success");
    } catch {
      notify("Invalid backup JSON.", "info");
    }
  }

  const list = tab === "watchlist" ? watchlist : history;
  const totalMedia = (profile?.movieCount || 0) + (profile?.tvCount || 0);
  const moviePct =
    totalMedia > 0 ? Math.round(((profile?.movieCount || 0) / totalMedia) * 100) : 50;

  return (
    <div className="space-y-12">
      {/* Personal Taste Profile (open hairline grid, no nested boxes) */}
      {profile && profile.totalSignals > 0 && (
        <section className="pb-10 hairline-b grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">
          <div className="space-y-4">
            <p className="text-[13px] text-[var(--accent)]">Your taste profile</p>
            <h2 className="font-editorial text-[36px] leading-tight text-[var(--text)]">
              {profile.vibeTitle}
            </h2>
            <p className="text-[14px] leading-[1.6] text-[var(--muted)]">
              Built privately in your browser from your saved titles, history, and reactions.
            </p>
            <div className="flex flex-wrap gap-6 pt-2 text-[14px]">
              <div>
                <div className="font-editorial text-[32px] leading-none text-[var(--text)]">
                  {profile.watchlistCount}
                </div>
                <div className="text-[12px] text-[var(--muted)] mt-1">Saved</div>
              </div>
              <div>
                <div className="font-editorial text-[32px] leading-none text-[var(--accent)]">
                  {profile.historyCount}
                </div>
                <div className="text-[12px] text-[var(--muted)] mt-1">Watched</div>
              </div>
              <div>
                <div className="font-editorial text-[32px] leading-none text-[var(--text)]">
                  {profile.reactionCount}
                </div>
                <div className="text-[12px] text-[var(--muted)] mt-1">Rated</div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <p className="text-[14px] font-medium text-[var(--text)]">Top genres</p>
            {profile.topGenres.length > 0 ? (
              <div className="space-y-3.5">
                {profile.topGenres.slice(0, 4).map((g) => (
                  <div key={g.name} className="space-y-1.5">
                    <div className="flex justify-between text-[13px]">
                      <span className="text-[var(--text-2)]">{g.name}</span>
                      <span className="text-[var(--accent)]">{g.pct}%</span>
                    </div>
                    <div className="h-[2px] w-full bg-[var(--line)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-500"
                        style={{ width: `${g.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[14px] text-[var(--muted)]">
                Save or watch a few titles to unlock your genre breakdown.
              </p>
            )}
          </div>

          <div className="space-y-5">
            <div className="space-y-2.5">
              <div className="flex justify-between text-[13px]">
                <span className="text-[var(--text-2)]">Movies {moviePct}%</span>
                <span className="text-[var(--muted)]">Series {100 - moviePct}%</span>
              </div>
              <div className="h-[2px] w-full bg-[var(--line)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)]"
                  style={{ width: `${moviePct}%` }}
                />
              </div>
              {profile.topLanguages.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {profile.topLanguages.map((l) => (
                    <span
                      key={l.name}
                      className="px-3 py-1 rounded-full border border-[var(--line)] text-[12px] text-[var(--text-2)]"
                    >
                      {l.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleExport}
                className="btn-secondary py-2 px-4 text-[13px]"
              >
                Export backup
              </button>
              <button
                type="button"
                onClick={handleImport}
                className="btn-secondary py-2 px-4 text-[13px]"
              >
                Import
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Tabs & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-full border border-[var(--line)] p-0.5">
          <button
            type="button"
            onClick={() => setTab("watchlist")}
            className={`px-5 py-2 rounded-full text-[14px] transition-colors ${
              tab === "watchlist"
                ? "bg-[var(--text)] text-[var(--bg)] font-semibold"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            Saved ({watchlist.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`px-5 py-2 rounded-full text-[14px] transition-colors ${
              tab === "history"
                ? "bg-[var(--text)] text-[var(--bg)] font-semibold"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            History ({history.length})
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <Link href="/roulette" className="btn-secondary py-2 px-4 text-[13px]">
            Spin roulette
          </Link>
          {tab === "history" && history.length > 0 && (
            <button
              type="button"
              onClick={() => clearHistory()}
              className="btn-secondary py-2 px-4 text-[13px]"
            >
              Clear history
            </button>
          )}
        </div>
      </div>

      {/* Empty State or Grid */}
      {list.length === 0 ? (
        <div className="hairline-t hairline-b py-16 text-center space-y-4">
          <h3 className="card-title">
            {tab === "watchlist"
              ? "Your watchlist is empty"
              : "No recently watched titles yet"}
          </h3>
          <p className="text-[15px] text-[var(--muted)] max-w-md mx-auto">
            {tab === "watchlist"
              ? "Save any movie or series with + Watchlist to build your personal library."
              : "Titles you play appear here automatically so you can resume right away."}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link href="/catalog" className="btn-primary">
              Browse catalog
            </Link>
            <Link href="/roulette" className="btn-secondary">
              Try roulette
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-x-4 sm:gap-y-7">
          {list.map((item) => {
            const href =
              tab === "history" && item.media_type === "tv"
                ? `/watch/tv/${item.id}?s=${item.season || 1}&e=${item.episode || 1}`
                : `/watch/${item.media_type}/${item.id}`;
            return (
              <div
                key={`${tab}-${item.media_type}-${item.id}`}
                className="poster-card relative group"
              >
                <button
                  type="button"
                  onClick={() =>
                    tab === "watchlist"
                      ? toggleWatchlist(item)
                      : removeFromHistory(item.media_type, item.id)
                  }
                  aria-label="Remove item"
                  className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full nav-pill text-[var(--text)] hover:border-[var(--accent)] text-sm flex items-center justify-center transition-colors"
                >
                  ×
                </button>
                <Link href={href} className="space-y-3">
                  <div className="poster-shell">
                    {item.poster_url ? (
                      <img
                        src={item.poster_url}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[13px] text-[var(--muted)] p-3 text-center">
                        {item.title}
                      </div>
                    )}
                    {tab === "history" && item.media_type === "tv" && (
                      <span className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full nav-pill text-[12px] text-[var(--text)]">
                        S{item.season || 1} · E{item.episode || 1}
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5 px-0.5">
                    <h3 className="card-title truncate">{item.title}</h3>
                    <div className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                      {Number(item.rating || 0) > 0 && (
                        <span className="text-[var(--accent)]">
                          ★ {Number(item.rating).toFixed(1)}
                        </span>
                      )}
                      {item.year && <span>{item.year}</span>}
                      <span>{item.media_type === "tv" ? "Series" : "Movie"}</span>
                    </div>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
