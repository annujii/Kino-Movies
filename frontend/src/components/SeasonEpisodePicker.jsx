"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { API_BASE } from "@/lib/constants";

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

export default function SeasonEpisodePicker({
  tmdbId,
  seasons = [],
  activeSeason = 1,
  activeEpisode = 1,
  initialEpisodes = [],
  viewSeason: controlledSeason,
  onViewSeasonChange,
  sharedEpisodes,
  sharedLoading,
  selectedLang = "",
  episodeGroups = [],
}) {
  const isControlled = typeof onViewSeasonChange === "function";
  const [localSeason, setLocalSeason] = useState(activeSeason);
  const [groupSeason, setGroupSeason] = useState(1);
  const [localEpisodes, setLocalEpisodes] = useState(
    localSeason === activeSeason && initialEpisodes.length > 0 ? initialEpisodes : []
  );
  const [localLoading, setLocalLoading] = useState(
    !(localSeason === activeSeason && initialEpisodes.length > 0)
  );
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState("detailed");
  const [watchedEps, setWatchedEps] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [groupData, setGroupData] = useState(null);
  const [groupLoading, setGroupLoading] = useState(false);

  const viewSeason = selectedGroupId
    ? groupSeason
    : isControlled
    ? controlledSeason
    : localSeason;
  const setViewSeason = (val) => {
    if (selectedGroupId) setGroupSeason(val);
    else if (isControlled) onViewSeasonChange(val);
    else setLocalSeason(val);
  };
  const episodes = isControlled ? sharedEpisodes || [] : localEpisodes;
  const loading = isControlled ? Boolean(sharedLoading) : localLoading;

  useEffect(() => {
    if (!isControlled) setLocalSeason(activeSeason);
  }, [activeSeason, isControlled]);

  useEffect(() => {
    setWatchedEps(readWatched(tmdbId, viewSeason));
  }, [tmdbId, viewSeason]);

  // Fetch alternate TMDB episode group ordering (split-cour / Digital / DVD / Story Arc) on demand
  useEffect(() => {
    if (!selectedGroupId) {
      setGroupData(null);
      setGroupLoading(false);
      return;
    }
    let cancelled = false;
    async function loadGroup() {
      setGroupLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/tv/${tmdbId}/episode-group/${encodeURIComponent(selectedGroupId)}`);
        if (!res.ok) throw new Error(`Status ${res.status}`);
        const data = await res.json();
        if (!cancelled) {
          setGroupData(data);
          if (data?.groups?.length > 0) {
            setGroupSeason(data.groups[0].group_number);
          }
        }
      } catch {
        if (!cancelled) setGroupData(null);
      } finally {
        if (!cancelled) setGroupLoading(false);
      }
    }
    loadGroup();
    return () => {
      cancelled = true;
    };
  }, [tmdbId, selectedGroupId]);

  useEffect(() => {
    if (isControlled || selectedGroupId) return;
    if (viewSeason === activeSeason && initialEpisodes.length > 0) {
      setLocalEpisodes(initialEpisodes);
      setLocalLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    async function load() {
      setLocalLoading(true);
      setError(null);
      try {
        const res = await fetch(`${API_BASE}/api/tv/${tmdbId}/season/${viewSeason}`);
        if (!res.ok) throw new Error(`Status ${res.status}`);
        const data = await res.json();
        if (!cancelled) setLocalEpisodes(data.episodes || []);
      } catch {
        if (!cancelled) {
          const meta = seasons.find((s) => s.season_number === viewSeason);
          const count = meta?.episode_count || 0;
          if (count > 0) {
            setLocalEpisodes(
              Array.from({ length: count }, (_, i) => ({
                episode_number: i + 1,
                name: `Episode ${i + 1}`,
                overview: "",
                air_date: "",
                still_url: null,
                runtime: null,
                rating: 0,
              }))
            );
          } else {
            setError("Episodes could not be loaded right now.");
          }
        }
      } finally {
        if (!cancelled) setLocalLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [isControlled, tmdbId, viewSeason, activeSeason, initialEpisodes, seasons, selectedGroupId]);

  const effectiveSeasons = useMemo(() => {
    if (selectedGroupId && groupData?.groups?.length) {
      return groupData.groups.map((g) => ({
        season_number: g.group_number,
        name: g.name,
        episode_count: g.episode_count,
        air_date: "",
        poster_url: null,
        is_group: true,
        episodes: g.episodes || [],
      }));
    }
    return seasons;
  }, [selectedGroupId, groupData, seasons]);

  const activeEpisodes = useMemo(() => {
    if (selectedGroupId && groupData?.groups?.length) {
      const grp = groupData.groups.find((g) => g.group_number === viewSeason) || groupData.groups[0];
      return grp?.episodes || [];
    }
    return episodes;
  }, [selectedGroupId, groupData, viewSeason, episodes]);

  const activeSeasonMeta = useMemo(
    () => effectiveSeasons.find((s) => s.season_number === viewSeason) || effectiveSeasons[0] || null,
    [effectiveSeasons, viewSeason]
  );

  const filteredEpisodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeEpisodes;
    return activeEpisodes.filter(
      (ep) =>
        String(ep.episode_number).includes(q) ||
        `e${ep.episode_number}`.includes(q) ||
        (ep.name || "").toLowerCase().includes(q) ||
        (ep.overview || "").toLowerCase().includes(q)
    );
  }, [activeEpisodes, search]);

  function toggleWatched(e, epNum) {
    e.preventDefault();
    e.stopPropagation();
    setWatchedEps((prev) => {
      const next = prev.includes(epNum) ? prev.filter((n) => n !== epNum) : [...prev, epNum];
      try {
        window.localStorage.setItem(getWatchedKey(tmdbId, viewSeason), JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  if (!seasons || seasons.length === 0) return null;

  const langSuffix = selectedLang ? `&lang=${encodeURIComponent(selectedLang)}` : "";
  const isBusy = loading || groupLoading;
  const totalInSeason = isBusy
    ? activeSeasonMeta?.episode_count || 0
    : activeEpisodes.length || activeSeasonMeta?.episode_count || 0;
  const watchedCount = watchedEps.filter((n) => n <= totalInSeason).length;
  const watchedPct = totalInSeason > 0 ? Math.round((watchedCount / totalInSeason) * 100) : 0;

  return (
    <section id="episodes" className="pt-8 hairline-t space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="section-heading">Seasons &amp; episodes</h2>
          <p className="text-[14px] text-[var(--muted)]">
            {effectiveSeasons.length} {effectiveSeasons.length === 1 ? "part" : "seasons / parts"} ·{" "}
            {watchedCount}/{totalInSeason} watched in{" "}
            {activeSeasonMeta?.name || `Season ${viewSeason}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find episode # or title..."
            aria-label="Filter episodes"
            className="h-10 w-52 px-4 rounded-full bg-transparent border border-[var(--line)] text-[14px] text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
          />

          <div className="inline-flex rounded-full border border-[var(--line)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("detailed")}
              className={`px-3.5 py-1.5 rounded-full text-[13px] transition-colors ${
                viewMode === "detailed"
                  ? "bg-[var(--text)] text-[var(--bg)] font-semibold"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              Detailed
            </button>
            <button
              type="button"
              onClick={() => setViewMode("compact")}
              className={`px-3.5 py-1.5 rounded-full text-[13px] transition-colors ${
                viewMode === "compact"
                  ? "bg-[var(--text)] text-[var(--bg)] font-semibold"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              Parts grid
            </button>
          </div>
        </div>
      </div>

      {/* Alternate Ordering / Split-Cour Selector (TMDB episode_groups) */}
      {episodeGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-[var(--muted)] mr-1">Order:</span>
          <button
            type="button"
            onClick={() => {
              setSelectedGroupId("");
              setViewSeason(activeSeason);
            }}
            className={`px-3.5 py-1.5 rounded-full text-[13px] border transition-colors ${
              !selectedGroupId
                ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold"
                : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--accent)]"
            }`}
          >
            Standard ({seasons.length})
          </button>
          {episodeGroups.slice(0, 14).map((g) => {
            const active = selectedGroupId === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGroupId(g.id)}
                title={`${g.name} (${g.type_label})`}
                className={`px-3.5 py-1.5 rounded-full text-[13px] border transition-colors ${
                  active
                    ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold"
                    : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--accent)]"
                }`}
              >
                {g.name}
                <span className={`ml-1.5 text-[11px] ${active ? "opacity-75" : "text-[var(--muted)]"}`}>
                  {g.group_count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Visual Season Poster Shelf */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 gap-5">
        {effectiveSeasons.map((s) => {
          const isSelected = s.season_number === viewSeason;
          const isPlayingSeason = !selectedGroupId && s.season_number === activeSeason;
          return (
            <button
              key={s.season_number}
              type="button"
              onClick={() => {
                setViewSeason(s.season_number);
                setSearch("");
              }}
              data-selected={isSelected ? "true" : "false"}
              className="poster-card text-left space-y-2.5"
            >
              <div className="poster-shell">
                {s.poster_url ? (
                  <img
                    src={s.poster_url}
                    alt={s.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-editorial text-[32px] text-[var(--muted)]">
                    {s.season_number === 0 ? "SP" : `S${s.season_number}`}
                  </div>
                )}
              </div>
              <div className="space-y-0.5">
                <div
                  className={`font-editorial text-[22px] leading-tight truncate ${
                    isSelected ? "text-[var(--accent)]" : "text-[var(--text)]"
                  }`}
                >
                  {s.is_group ? s.name : s.season_number === 0 ? "Specials" : `Season ${s.season_number}`}
                </div>
                <div className="text-[13px] text-[var(--muted)] truncate">
                  {s.episode_count || 0} {s.episode_count === 1 ? "ep" : "eps"}
                  {s.air_date ? ` · ${s.air_date.slice(0, 4)}` : ""}
                  {isPlayingSeason ? " · Playing" : isSelected ? " · Viewing" : ""}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Subtle Progress Rule */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[13px] text-[var(--muted)]">
          <span>
            {activeSeasonMeta?.name || `Season ${viewSeason}`} · {totalInSeason} episodes
          </span>
          <span className="text-[var(--accent)]">{watchedPct}% watched</span>
        </div>
        <div className="h-[2px] w-full bg-[var(--line)] overflow-hidden">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-300"
            style={{ width: `${watchedPct}%` }}
          />
        </div>
      </div>

      {/* Episode List */}
      {isBusy ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 rounded-[12px] skeleton-shimmer" />
          ))}
        </div>
      ) : error ? (
        <div className="text-[15px] text-[var(--muted)] py-8 text-center">{error}</div>
      ) : filteredEpisodes.length === 0 ? (
        <div className="text-[15px] text-[var(--muted)] py-8 text-center">
          No episodes match &ldquo;{search}&rdquo;.
        </div>
      ) : viewMode === "compact" ? (
        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2.5">
          {filteredEpisodes.map((ep) => {
            const isActive = viewSeason === activeSeason && ep.episode_number === activeEpisode;
            const isWatched = watchedEps.includes(ep.episode_number);
            return (
              <Link
                key={ep.episode_number}
                href={`/watch/tv/${tmdbId}?s=${ep.target_season ?? viewSeason}&e=${ep.target_episode ?? ep.episode_number}${langSuffix}#player`}
                title={ep.name}
                className={`h-11 rounded-full border flex items-center justify-center text-[13px] transition-colors ${
                  isActive
                    ? "bg-[var(--text)] border-[var(--text)] text-[var(--bg)] font-semibold"
                    : isWatched
                    ? "border-[var(--accent)] text-[var(--accent)]"
                    : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text)]"
                }`}
              >
                EP {String(ep.episode_number).padStart(2, "0")}
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 max-h-[560px] overflow-y-auto custom-scroll pr-1">
          {filteredEpisodes.map((ep) => {
            const isActive = viewSeason === activeSeason && ep.episode_number === activeEpisode;
            const isWatched = watchedEps.includes(ep.episode_number);
            return (
              <Link
                key={ep.episode_number}
                href={`/watch/tv/${tmdbId}?s=${ep.target_season ?? viewSeason}&e=${ep.target_episode ?? ep.episode_number}${langSuffix}#player`}
                className={`group flex flex-col sm:flex-row gap-4 py-4 hairline-b transition-colors ${
                  isActive ? "border-[var(--accent)]" : ""
                }`}
              >
                <div className="relative w-full sm:w-40 aspect-video rounded-[10px] overflow-hidden bg-[#11151d] shrink-0 flex items-center justify-center">
                  <span className="text-[13px] text-[var(--muted)]">
                    S{String(viewSeason).padStart(2, "0")}E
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

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      className={`font-editorial text-[24px] leading-tight line-clamp-1 ${
                        isActive
                          ? "text-[var(--accent)]"
                          : "text-[var(--text)] group-hover:text-[var(--accent)]"
                      }`}
                    >
                      {ep.episode_number}. {ep.name}
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => toggleWatched(e, ep.episode_number)}
                      className={`shrink-0 text-[12px] pt-1 transition-colors ${
                        isWatched
                          ? "text-[var(--accent)]"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {isWatched ? "✓ Seen" : "Mark"}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--muted)]">
                    {ep.runtime ? <span>{ep.runtime}m</span> : null}
                    {ep.rating > 0 ? (
                      <span className="text-[var(--accent)]">
                        ★ {ep.rating.toFixed(1)}
                      </span>
                    ) : null}
                    {ep.air_date ? <span>{ep.air_date}</span> : null}
                    {isUpcomingEp(ep) && (
                      <span className="px-2 py-0.5 rounded-full border border-[var(--accent)] text-[11px] text-[var(--accent)]">
                        Upcoming
                      </span>
                    )}
                    {isActive && <span className="text-[var(--accent)]">Selected</span>}
                  </div>

                  <p className="text-[14px] leading-[1.6] text-[var(--text-2)] line-clamp-2">
                    {ep.overview ||
                      (isUpcomingEp(ep)
                        ? `Scheduled to air${ep.air_date ? ` on ${ep.air_date}` : ""}.`
                        : `Watch Season ${viewSeason} Episode ${ep.episode_number} on KINOMOVIES.`)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
