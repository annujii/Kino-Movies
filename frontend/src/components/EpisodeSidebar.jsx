"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { API_BASE, formatRuntime } from "@/lib/constants";
import WatchlistButton from "./WatchlistButton";
import { TrailerButton } from "./MediaExtras";

function getWatchedKey(tmdbId, seasonNum) {
  return `streamhub_watched_${tmdbId}_s${seasonNum}`;
}

function readWatched(tmdbId, seasonNum) {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(getWatchedKey(tmdbId, seasonNum));
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function isUpcomingEp(ep) {
  if (!ep) return false;
  if (String(ep.name || "").trim().toUpperCase() === "TBA") return true;
  if (ep.air_date && /^\d{4}-\d{2}-\d{2}$/.test(ep.air_date)) {
    return ep.air_date > new Date().toISOString().slice(0, 10);
  }
  return false;
}

export default function EpisodeSidebar({
  item,
  season = 1,
  episode = 1,
  seasons = [],
  initialEpisodes = [],
  viewSeason: controlledSeason,
  onViewSeasonChange,
  sharedEpisodes,
  sharedLoading,
  collection = null,
  selectedLang = "",
  recommendations = [],
}) {
  const router = useRouter();
  const isControlled = typeof onViewSeasonChange === "function";
  const [localSeason, setLocalSeason] = useState(season);
  const viewSeason = isControlled ? controlledSeason : localSeason;
  const setViewSeason = isControlled ? onViewSeasonChange : setLocalSeason;

  const [localEpisodes, setLocalEpisodes] = useState(
    season === viewSeason && initialEpisodes.length > 0 ? initialEpisodes : []
  );
  const [localLoading, setLocalLoading] = useState(false);
  const episodes = isControlled ? sharedEpisodes || [] : localEpisodes;
  const loading = isControlled ? Boolean(sharedLoading) : localLoading;

  const [search, setSearch] = useState("");
  const [watchedEps, setWatchedEps] = useState([]);

  useEffect(() => {
    if (!isControlled) setLocalSeason(season);
  }, [season, isControlled]);

  useEffect(() => {
    if (!item?.id || item?.media_type !== "tv") return;
    setWatchedEps(readWatched(item.id, viewSeason));
  }, [item?.id, item?.media_type, viewSeason]);

  useEffect(() => {
    if (isControlled || item?.media_type !== "tv") return;
    if (viewSeason === season && initialEpisodes.length > 0) {
      setLocalEpisodes(initialEpisodes);
      setLocalLoading(false);
      return;
    }

    let cancelled = false;
    async function load() {
      setLocalLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/tv/${item.id}/season/${viewSeason}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!cancelled) setLocalEpisodes(data.episodes || []);
      } catch {
        if (!cancelled) {
          const meta = seasons.find((s) => s.season_number === viewSeason);
          const count = meta?.episode_count || 0;
          setLocalEpisodes(
            Array.from({ length: count }, (_, i) => ({
              episode_number: i + 1,
              name: `Episode ${i + 1}`,
              overview: "",
              runtime: null,
              still_url: null,
            }))
          );
        }
      } finally {
        if (!cancelled) setLocalLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [isControlled, item?.id, item?.media_type, viewSeason, season, initialEpisodes, seasons]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter(
      (ep) =>
        String(ep.episode_number).includes(q) ||
        `e${ep.episode_number}`.includes(q) ||
        (ep.name || "").toLowerCase().includes(q)
    );
  }, [episodes, search]);

  function toggleWatched(e, epNum) {
    e.preventDefault();
    e.stopPropagation();
    setWatchedEps((prev) => {
      const next = prev.includes(epNum) ? prev.filter((n) => n !== epNum) : [...prev, epNum];
      try {
        window.localStorage.setItem(getWatchedKey(item.id, viewSeason), JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  const langSuffix = selectedLang ? `&lang=${encodeURIComponent(selectedLang)}` : "";

  // Mode 1: TV Series — Season & Episode Queue
  if (item?.media_type === "tv" && seasons.length > 0) {
    const totalInSeason =
      episodes.length ||
      seasons.find((s) => s.season_number === viewSeason)?.episode_count ||
      0;
    const watchedCount = watchedEps.filter((n) => n <= totalInSeason).length;
    const pct = totalInSeason > 0 ? Math.round((watchedCount / totalInSeason) * 100) : 0;

    return (
      <aside className="flex flex-col border-l-0 lg:border-l lg:border-[var(--line)] lg:pl-6 h-[430px] lg:h-[520px] space-y-4">
        <div className="space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-[26px] leading-none text-[var(--text)]">
              {seasons.length} {seasons.length === 1 ? "season" : "seasons"}
            </h2>
            <span className="text-[13px] text-[var(--muted)]">
              {watchedCount}/{totalInSeason}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-[68px] overflow-y-auto custom-scroll pr-1">
            {seasons.map((s) => {
              const isSelected = s.season_number === viewSeason;
              const label = s.season_number === 0 ? "Specials" : `S${s.season_number}`;
              return (
                <button
                  key={`sp-${s.season_number}`}
                  type="button"
                  onClick={() => {
                    setViewSeason(s.season_number);
                    setSearch("");
                  }}
                  title={`${s.name} (${s.episode_count || 0} episodes)`}
                  className={`px-3 py-1 rounded-full text-[13px] border transition-colors ${
                    isSelected
                      ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold"
                      : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--accent)]"
                  }`}
                >
                  {label}
                  <span
                    className={`ml-1 text-[11px] ${
                      isSelected ? "opacity-75" : "text-[var(--muted)]"
                    }`}
                  >
                    {s.episode_count || 0}
                  </span>
                </button>
              );
            })}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Find in S${viewSeason}...`}
            aria-label="Search episodes"
            className="w-full h-10 px-4 rounded-full bg-transparent border border-[var(--line)] text-[14px] text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
          />

          <div className="h-[2px] w-full bg-[var(--line)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll pr-1 divide-y divide-[var(--line)]">
          {loading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-12 rounded-[10px] skeleton-shimmer" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-[14px] text-[var(--muted)]">
              No episodes match &ldquo;{search}&rdquo;.
            </div>
          ) : (
            filtered.map((ep) => {
              const isCurrent = viewSeason === season && ep.episode_number === episode;
              const isWatched = watchedEps.includes(ep.episode_number);
              return (
                <Link
                  key={ep.episode_number}
                  href={`/watch/tv/${item.id}?s=${viewSeason}&e=${ep.episode_number}${langSuffix}#player`}
                  className={`group flex items-center gap-3 py-2.5 px-1.5 transition-colors ${
                    isCurrent ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"
                  }`}
                >
                  <div className="relative w-16 aspect-video rounded-[8px] overflow-hidden bg-[#11151d] shrink-0 flex items-center justify-center">
                    <span className="text-[12px] text-[var(--muted)]">
                      {String(ep.episode_number).padStart(2, "0")}
                    </span>
                    {ep.still_url ? (
                      <img
                        src={ep.still_url}
                        alt={ep.name}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : null}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span
                        className={`text-[12px] shrink-0 ${
                          isCurrent ? "text-[var(--accent)] font-semibold" : "text-[var(--muted)]"
                        }`}
                      >
                        E{String(ep.episode_number).padStart(2, "0")}
                      </span>
                      <span
                        className={`text-[14px] truncate ${
                          isCurrent ? "text-[var(--text)] font-medium" : "text-[var(--text-2)]"
                        }`}
                      >
                        {ep.name || `Episode ${ep.episode_number}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-[var(--muted)]">
                      {isCurrent && <span className="text-[var(--accent)]">Playing</span>}
                      {isUpcomingEp(ep) && <span className="text-[var(--accent)]">Upcoming</span>}
                      {ep.runtime ? <span>{ep.runtime}m</span> : null}
                      {ep.rating > 0 ? <span>★ {ep.rating.toFixed(1)}</span> : null}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => toggleWatched(e, ep.episode_number)}
                    aria-label={isWatched ? "Mark unwatched" : "Mark watched"}
                    className={`w-7 h-7 rounded-full border flex items-center justify-center text-[12px] shrink-0 transition-colors ${
                      isWatched
                        ? "border-[var(--accent)] text-[var(--accent)]"
                        : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--text)] hover:text-[var(--text)]"
                    }`}
                  >
                    {isWatched ? "✓" : ""}
                  </button>
                </Link>
              );
            })
          )}
        </div>

        <div className="pt-3 hairline-t flex items-center justify-between gap-2 shrink-0 text-[13px]">
          <button
            type="button"
            onClick={() => {
              const target = episodes.find((ep) => !watchedEps.includes(ep.episode_number));
              if (target) {
                router.push(
                  `/watch/tv/${item.id}?s=${viewSeason}&e=${target.episode_number}${langSuffix}#player`
                );
              }
            }}
            className="text-[var(--accent)] hover:opacity-80 transition-opacity"
          >
            Next unwatched →
          </button>
          <a href="#episodes" className="text-[var(--muted)] hover:text-[var(--text)] transition-colors">
            Full guide ↓
          </a>
        </div>
      </aside>
    );
  }

  // Mode 2: Movie Collection / Parts
  if (item?.media_type === "movie" && collection?.parts?.length > 1) {
    return (
      <aside className="flex flex-col border-l-0 lg:border-l lg:border-[var(--line)] lg:pl-6 max-h-[520px] space-y-4">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <h2 className="font-editorial text-[26px] leading-none text-[var(--text)] truncate">
            {collection.name}
          </h2>
          <span className="text-[13px] text-[var(--muted)] shrink-0">
            {collection.parts.length} parts
          </span>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll pr-1 divide-y divide-[var(--line)]">
          {collection.parts.map((part, idx) => {
            const isCurrent = String(part.id) === String(item.id);
            return (
              <Link
                key={part.id}
                href={`/watch/movie/${part.id}#player`}
                className={`group flex items-center gap-3 py-3 px-1.5 transition-colors ${
                  isCurrent ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"
                }`}
              >
                <div className="w-12 aspect-[2/3] rounded-[8px] overflow-hidden bg-[#11151d] shrink-0">
                  {part.poster_url ? (
                    <img
                      src={part.poster_url}
                      alt={part.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : null}
                </div>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div
                    className={`text-[12px] ${
                      isCurrent ? "text-[var(--accent)] font-medium" : "text-[var(--muted)]"
                    }`}
                  >
                    Part {idx + 1}
                    {isCurrent ? " · Playing" : ""}
                  </div>
                  <div className="text-[15px] text-[var(--text)] truncate group-hover:text-[var(--accent)]">
                    {part.title}
                  </div>
                  <div className="text-[12px] text-[var(--muted)]">
                    {part.year ? `${part.year}` : ""}
                    {Number(part.rating || 0) > 0
                      ? `${part.year ? " · " : ""}★ ${Number(part.rating).toFixed(1)}`
                      : ""}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="pt-3 hairline-t flex flex-wrap items-center gap-2 shrink-0">
          <WatchlistButton item={item} />
          <TrailerButton trailerKey={item.trailer_key} title={item.title} />
        </div>
      </aside>
    );
  }

  // Mode 3: Single Movie — Quick Info & Up Next
  const runtimeLabel = formatRuntime(item?.runtime);
  return (
    <aside className="flex flex-col border-l-0 lg:border-l lg:border-[var(--line)] lg:pl-6 max-h-[540px] space-y-5">
      <div className="space-y-4 pb-5 hairline-b shrink-0">
        <div className="flex gap-3.5">
          {item?.poster_url && (
            <img
              src={item.poster_url}
              alt={item.title}
              className="w-16 aspect-[2/3] rounded-[10px] object-cover border border-[var(--line)] shrink-0"
            />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="font-editorial text-[26px] leading-tight text-[var(--text)] line-clamp-2">
              {item?.title}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--muted)]">
              {Number(item?.rating || 0) > 0 && (
                <span className="text-[var(--accent)]">
                  ★ {Number(item.rating).toFixed(1)}
                </span>
              )}
              {item?.year && <span>{item.year}</span>}
              {runtimeLabel && <span>{runtimeLabel}</span>}
            </div>
            {item?.language_name && (
              <div className="text-[12px] text-[var(--text-2)]">
                Audio: {item.language_name}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <WatchlistButton item={item} />
          <TrailerButton trailerKey={item?.trailer_key} title={item?.title} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scroll pr-1 space-y-3">
        {recommendations.length > 0 ? (
          <>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-[var(--text)] font-medium">Up next</span>
              <a href="#similar" className="text-[var(--muted)] hover:text-[var(--accent)]">
                See all ↓
              </a>
            </div>
            <div className="divide-y divide-[var(--line)]">
              {recommendations.slice(0, 6).map((rec) => (
                <Link
                  key={`${rec.media_type}-${rec.id}`}
                  href={`/watch/${rec.media_type}/${rec.id}`}
                  className="group flex items-center gap-3 py-2.5 transition-colors hover:bg-white/[0.02]"
                >
                  <div className="w-11 aspect-[2/3] rounded-[6px] overflow-hidden bg-[#11151d] shrink-0">
                    {rec.poster_url ? (
                      <img
                        src={rec.poster_url}
                        alt={rec.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] text-[var(--text)] truncate group-hover:text-[var(--accent)]">
                      {rec.title}
                    </div>
                    <div className="text-[12px] text-[var(--muted)]">
                      {rec.year ? rec.year : ""}
                      {Number(rec.rating || 0) > 0
                        ? `${rec.year ? " · " : ""}★ ${Number(rec.rating).toFixed(1)}`
                        : ""}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </>
        ) : (
          <p className="text-[14px] text-[var(--muted)] leading-relaxed">
            {item?.overview}
          </p>
        )}
      </div>
    </aside>
  );
}
