"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/constants";
import { isInWatchlist, toggleWatchlist } from "@/lib/storage";
import { useUi } from "./UiProvider";

const MOODS = [
  { key: "mind", label: "Mind-bending", genre: "thriller", lang: "", desc: "Twists, suspense & sharp plots" },
  { key: "adrenaline", label: "Adrenaline rush", genre: "action", lang: "", desc: "Stunts & fast pacing" },
  { key: "desi", label: "Indian hits", genre: "", lang: "hindi", desc: "Bollywood & Hindi favorites" },
  { key: "laugh", label: "Laugh out loud", genre: "comedy", lang: "", desc: "Lighthearted fun & wit" },
  { key: "horror", label: "Late-night chills", genre: "horror", lang: "", desc: "Tension & quiet dread" },
  { key: "scifi", label: "Cosmic sci-fi", genre: "science-fiction", lang: "", desc: "Future worlds & scale" },
  { key: "korean", label: "Korean vibe", genre: "", lang: "korean", desc: "Top K-movies & K-dramas" },
  { key: "romance", label: "Feel-good romance", genre: "romance", lang: "", desc: "Warm stories & chemistry" },
];

export default function RouletteClient({ seedItems = [] }) {
  const { notify } = useUi();
  const [mood, setMood] = useState(MOODS[0]);
  const [mediaType, setMediaType] = useState("all");
  const [minRating, setMinRating] = useState(6.5);
  const [pool, setPool] = useState(seedItems);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState(null);
  const [displayItem, setDisplayItem] = useState(seedItems[0] || null);
  const [saved, setSaved] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (winner) setSaved(isInWatchlist(winner.media_type, winner.id));
  }, [winner]);

  async function fetchPoolForSpin() {
    const page = Math.floor(Math.random() * 4) + 1;
    const qs = new URLSearchParams({ page: String(page) });
    if (mediaType !== "all") qs.set("media_type", mediaType);
    if (mood.genre) qs.set("genre", mood.genre);
    if (mood.lang) qs.set("language", mood.lang);
    qs.set("sort_by", minRating >= 7.5 ? "vote_average.desc" : "popularity.desc");

    try {
      const res = await fetch(`${API_BASE}/api/catalog?${qs.toString()}`);
      if (!res.ok) return pool;
      const data = await res.json();
      let items = data.items || [];
      const filtered = items.filter((x) => Number(x.rating || 0) >= minRating);
      if (filtered.length >= 4) items = filtered;
      if (items.length > 0) {
        setPool(items);
        return items;
      }
    } catch {
      // fallback to existing pool
    }
    return pool;
  }

  async function handleSpin() {
    if (spinning) return;
    setSpinning(true);
    setWinner(null);

    const activePool = await fetchPoolForSpin();
    if (!activePool || activePool.length === 0) {
      setSpinning(false);
      notify("Could not load titles right now. Try another mood.", "info");
      return;
    }

    const finalPick = activePool[Math.floor(Math.random() * activePool.length)];
    let step = 0;
    const totalSteps = 22;

    const tick = () => {
      step += 1;
      if (step >= totalSteps) {
        setDisplayItem(finalPick);
        setWinner(finalPick);
        setSpinning(false);
        notify(`Tonight's pick: ${finalPick.title}`, "success");
        return;
      }
      const next = activePool[Math.floor(Math.random() * activePool.length)];
      setDisplayItem(next);
      const delay = 55 + Math.pow(step / totalSteps, 2.2) * 260;
      timerRef.current = setTimeout(tick, delay);
    };

    tick();
  }

  function handleSaveWinner() {
    if (!winner) return;
    const next = toggleWatchlist(winner);
    setSaved(next);
    notify(
      next ? `Saved "${winner.title}" to Watchlist` : `Removed "${winner.title}"`,
      next ? "success" : "info"
    );
  }

  return (
    <div className="space-y-12 max-w-5xl mx-auto">
      {/* Header */}
      <header className="space-y-3 pb-6 hairline-b">
        <p className="text-[14px] text-[var(--muted)]">Roulette</p>
        <h1 className="section-heading">Kya dekhein aaj raat?</h1>
        <p className="text-[16px] leading-[1.7] text-[var(--text-2)] max-w-2xl">
          Choose a mood, format, and minimum rating — then spin to land on tonight&apos;s movie or series.
        </p>
      </header>

      {/* Open Mood Controls */}
      <section className="space-y-6 pb-8 hairline-b">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {MOODS.map((m) => {
            const active = m.key === mood.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMood(m)}
                className={`text-left py-3 px-4 rounded-[14px] border transition-colors ${
                  active
                    ? "border-[var(--accent)] bg-white/[0.04]"
                    : "border-[var(--line)] hover:border-[var(--text-2)]"
                }`}
              >
                <div
                  className={`text-[15px] font-medium ${
                    active ? "text-[var(--accent)]" : "text-[var(--text)]"
                  }`}
                >
                  {m.label}
                </div>
                <div className="text-[13px] text-[var(--muted)] mt-0.5 line-clamp-1">
                  {m.desc}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex rounded-full border border-[var(--line)] p-0.5">
              {[
                { v: "all", l: "Any" },
                { v: "movie", l: "Movies" },
                { v: "tv", l: "Series" },
              ].map((t) => (
                <button
                  key={t.v}
                  type="button"
                  onClick={() => setMediaType(t.v)}
                  className={`px-4 py-1.5 rounded-full text-[13px] transition-colors ${
                    mediaType === t.v
                      ? "bg-[var(--text)] text-[var(--bg)] font-semibold"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-2 text-[14px]">
              <span className="text-[var(--muted)]">Rating</span>
              {[6.0, 7.0, 7.8].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setMinRating(r)}
                  className={`px-3 py-1 rounded-full border text-[13px] transition-colors ${
                    minRating === r
                      ? "border-[var(--accent)] text-[var(--accent)]"
                      : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text)]"
                  }`}
                >
                  {r}+
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSpin}
            disabled={spinning}
            className="btn-primary disabled:opacity-60"
          >
            {spinning ? "Spinning..." : winner ? "Spin again" : "Surprise me"}
          </button>
        </div>
      </section>

      {/* Spotlight Reveal Stage */}
      {displayItem && (
        <section className="flex flex-col md:flex-row items-center md:items-start gap-8 sm:gap-10">
          <div
            data-selected={winner ? "true" : "false"}
            className="poster-card w-56 sm:w-64 shrink-0"
          >
            <div
              className={`poster-shell ${
                spinning ? "opacity-75 transition-opacity" : ""
              }`}
            >
              {displayItem.poster_hd || displayItem.poster_url ? (
                <img
                  src={displayItem.poster_hd || displayItem.poster_url}
                  alt={displayItem.title}
                  className="w-full h-full object-cover"
                />
              ) : null}
            </div>
          </div>

          <div className="flex-1 text-center md:text-left space-y-4">
            <p className="text-[14px] text-[var(--accent)]">
              {spinning
                ? `Searching ${mood.label.toLowerCase()}...`
                : winner
                ? "Tonight's pick"
                : "Ready to spin"}
            </p>

            <h2 className="font-editorial text-[44px] sm:text-[56px] leading-[1.02] text-[var(--text)]">
              {displayItem.title}
            </h2>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1 text-[15px] text-[var(--text-2)]">
              {Number(displayItem.rating || 0) > 0 && (
                <span className="font-semibold text-[var(--accent)]">
                  ★ {Number(displayItem.rating).toFixed(1)}
                </span>
              )}
              {displayItem.year && <span>{displayItem.year}</span>}
              <span>{displayItem.media_type === "tv" ? "Series" : "Movie"}</span>
              {displayItem.primary_genre && <span>{displayItem.primary_genre}</span>}
              {displayItem.language_name && <span>{displayItem.language_name}</span>}
            </div>

            <p className="text-[16px] leading-[1.7] text-[var(--text-2)] max-w-2xl line-clamp-4">
              {displayItem.overview ||
                "Open the title page for details, trailer, and live servers."}
            </p>

            {!spinning && (
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                <Link
                  href={`/watch/${displayItem.media_type}/${displayItem.id}`}
                  className="btn-primary"
                >
                  Watch now
                </Link>
                {winner && (
                  <button
                    type="button"
                    onClick={handleSaveWinner}
                    className={`btn-secondary ${
                      saved ? "border-[var(--accent)] text-[var(--accent)]" : ""
                    }`}
                  >
                    {saved ? "✓ In Watchlist" : "+ Watchlist"}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
