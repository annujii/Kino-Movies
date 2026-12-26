"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { API_BASE } from "@/lib/constants";
import { useUi } from "./UiProvider";

function HealthDot({ status, latencyMs }) {
  const color =
    status === "live"
      ? "bg-[#8EF0B8]"
      : status === "protected"
      ? "bg-[#F6DA85]"
      : "bg-[#FF8A7A]";
  const label =
    status === "live"
      ? `Live${latencyMs ? ` · ${latencyMs}ms` : ""}`
      : status === "protected"
      ? "Browser"
      : "Offline";

  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
      <span className={`w-1.5 h-1.5 rounded-full ${color}`} />
      <span>{label}</span>
    </span>
  );
}

export default function AnimePlayer({
  anime,
  servers = [],
  currentEpisode = 1,
  totalEpisodes = 12,
  episodesList = [],
  seasonsChain = [],
  currentSeasonLabel = "Season 1",
  audio = "sub",
}) {
  const { notify } = useUi();
  const [serverList, setServerList] = useState(servers);
  const [activeIdx, setActiveIdx] = useState(0);
  const [isStarted, setIsStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [lightsOff, setLightsOff] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [sandboxOn, setSandboxOn] = useState(false);
  const playerStageRef = useRef(null);

  function handleFullscreen() {
    const el = playerStageRef.current;
    if (!el) return;
    const active = document.fullscreenElement || document.webkitFullscreenElement;
    if (active) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    } else {
      (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});
    }
  }
  const [probing, setProbing] = useState(false);
  const [showOffline, setShowOffline] = useState(false);
  const [epSearch, setEpSearch] = useState("");
  const [watched, setWatched] = useState([]);

  const hasThumbnails = episodesList.some((e) => e.thumbnail);
  const [viewMode, setViewMode] = useState(hasThumbnails ? "detailed" : "compact");

  const storageKey = `streamhub_anime_watched_${anime.id}`;

  useEffect(() => {
    setServerList(servers);
    setActiveIdx(0);
    setIsStarted(false);
    setLoading(false);
  }, [servers, currentEpisode, audio, anime.id]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const arr = raw ? JSON.parse(raw) : [];
      setWatched(Array.isArray(arr) ? arr : []);
    } catch {
      setWatched([]);
    }
  }, [storageKey]);

  useEffect(() => {
    function onKey(e) {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "l") setLightsOff((v) => !v);
      else if (k === "t") setTheaterMode((v) => !v);
      else if (k === "escape" && lightsOff) setLightsOff(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightsOff]);

  useEffect(() => {
    if (!isStarted) return;
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 3500);
    return () => clearTimeout(t);
  }, [isStarted, activeIdx, reloadKey]);

  const activeServer = serverList[activeIdx] || serverList[0] || null;
  const liveCount = serverList.filter((s) => s.health_status === "live").length;
  const offlineCount = serverList.filter((s) => s.health_status === "offline").length;

  const visibleServers = useMemo(() => {
    if (showOffline || offlineCount === 0) return serverList.map((s, idx) => ({ s, idx }));
    const alive = serverList
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => s.health_status !== "offline");
    return alive.length > 0 ? alive : serverList.map((s, idx) => ({ s, idx }));
  }, [serverList, showOffline, offlineCount]);

  const normalizedEpisodes = useMemo(() => {
    if (episodesList && episodesList.length > 0) return episodesList;
    const count = Math.max(1, Math.min(2000, Number(totalEpisodes || 12)));
    return Array.from({ length: count }, (_, i) => ({
      episode_number: i + 1,
      name: `Episode ${i + 1}`,
      thumbnail: null,
    }));
  }, [episodesList, totalEpisodes]);

  const filteredEpisodes = useMemo(() => {
    const q = epSearch.trim().toLowerCase();
    if (!q) return normalizedEpisodes;
    return normalizedEpisodes.filter(
      (ep) =>
        String(ep.episode_number).includes(q) ||
        `e${ep.episode_number}`.includes(q) ||
        (ep.name || "").toLowerCase().includes(q)
    );
  }, [normalizedEpisodes, epSearch]);

  const currentEpMeta = normalizedEpisodes.find((e) => e.episode_number === currentEpisode);

  function markWatched(epNum) {
    setWatched((prev) => {
      const next = prev.includes(epNum) ? prev : [...prev, epNum];
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function toggleWatched(e, epNum) {
    e.preventDefault();
    e.stopPropagation();
    setWatched((prev) => {
      const next = prev.includes(epNum) ? prev.filter((n) => n !== epNum) : [...prev, epNum];
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function startPlayback(idx = activeIdx) {
    const chosen = serverList[idx] || serverList[0];
    if (!chosen) return;
    setActiveIdx(idx);
    setIsStarted(true);
    setReloadKey((k) => k + 1);
    markWatched(currentEpisode);
    notify(`Launching ${chosen.label} — ${chosen.provider} (${audio === "dub" ? "Dub" : "Sub"})`, "success");
  }

  async function handleRecheck() {
    if (probing) return;
    setProbing(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/anime/details/${anime.id}?ep=${currentEpisode}&audio=${audio}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data.servers?.length) setServerList(data.servers);
      }
      notify("Latest auto-checked anime servers loaded.", "success");
    } catch {
      notify("Could not recheck anime servers.", "info");
    } finally {
      setProbing(false);
    }
  }

  const sandboxProps = sandboxOn
    ? {
        sandbox:
          "allow-scripts allow-same-origin allow-forms allow-presentation allow-orientation-lock allow-pointer-lock",
      }
    : {};

  const watchedCount = watched.filter((n) => n <= normalizedEpisodes.length).length;
  const watchedPct =
    normalizedEpisodes.length > 0
      ? Math.round((watchedCount / normalizedEpisodes.length) * 100)
      : 0;

  return (
    <section
      id="player"
      className={`space-y-12 ${theaterMode || lightsOff ? "relative z-[60]" : ""}`}
    >
      {lightsOff && (
        <div
          aria-hidden="true"
          onClick={() => setLightsOff(false)}
          className="fixed inset-0 z-[55] bg-black/92 backdrop-blur-sm cursor-pointer"
        />
      )}

      {/* Split-Theater Stage: Player Left + Episode Queue Right */}
      <div
        className={`relative z-[60] grid gap-6 items-start ${
          theaterMode
            ? "grid-cols-1"
            : "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]"
        }`}
      >
        <div className="min-w-0 space-y-4">
          {/* Zero Auto-Play Stage */}
          <div
            ref={playerStageRef}
            className={`relative w-full overflow-hidden rounded-[14px] border border-[var(--line)] bg-[#0c0f15] ${
              theaterMode
                ? "aspect-[21/9] max-h-[76vh]"
                : "aspect-video lg:max-h-[470px] xl:max-h-[520px]"
            }`}
          >
            {!isStarted ? (
              <div className="relative w-full h-full flex flex-col items-center justify-center text-center p-6 overflow-hidden group">
                {(currentEpMeta?.thumbnail || anime.banner_url) && (
                  <img
                    src={currentEpMeta?.thumbnail || anime.banner_url}
                    alt={anime.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-35 transition-transform duration-700 group-hover:scale-105"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(7,9,13,0.5) 0%, rgba(7,9,13,0.72) 55%, rgba(7,9,13,0.92) 100%)",
                  }}
                />
                <div className="relative z-10 flex flex-col items-center gap-5 max-w-xl">
                  <button
                    type="button"
                    onClick={() => startPlayback(activeIdx)}
                    aria-label="Play anime episode"
                    className="flex items-center justify-center w-20 h-20 rounded-full bg-[var(--text)] text-[var(--bg)] hover:scale-105 transition-transform"
                  >
                    <svg className="w-8 h-8 ml-1" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z" />
                    </svg>
                  </button>
                  <div className="space-y-1.5">
                    <p className="text-[13px] text-[var(--accent)]">
                      {currentSeasonLabel} · Episode {String(currentEpisode).padStart(2, "0")} ·{" "}
                      {audio === "dub" ? "Dub" : "Sub"}
                    </p>
                    <h3 className="font-editorial text-[28px] sm:text-[36px] leading-tight text-[var(--text)]">
                      {currentEpMeta?.name && currentEpMeta.name !== `Episode ${currentEpisode}`
                        ? currentEpMeta.name
                        : anime.title}
                    </h3>
                    <p className="text-[14px] text-[var(--muted)]">
                      Ready: {activeServer ? activeServer.provider : "None"}
                      {activeServer?.latency_ms ? ` · ${activeServer.latency_ms}ms` : ""} ·{" "}
                      {liveCount} live servers
                    </p>
                  </div>
                </div>
              </div>
            ) : activeServer ? (
              <>
                {loading && (
                  <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-[var(--bg)]/92 gap-3">
                    <div className="w-8 h-8 rounded-full border-2 border-[var(--line)] border-t-[var(--accent)] animate-spin" />
                    <span className="text-[14px] text-[var(--text-2)]">
                      Loading {activeServer.provider}...
                    </span>
                  </div>
                )}
                <iframe
                  key={`${activeServer.id}-${currentEpisode}-${audio}-${reloadKey}-${sandboxOn ? "sb" : "free"}`}
                  src={activeServer.url}
                  title={`${anime.title} EP ${currentEpisode}`}
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen *; picture-in-picture; encrypted-media; accelerometer; gyroscope; screen-wake-lock"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  onLoad={() => setLoading(false)}
                  {...sandboxProps}
                />
              </>
            ) : null}
          </div>

          {/* Flat Control Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 hairline-b">
            <div className="flex flex-wrap items-center gap-2">
              {isStarted ? (
                <button
                  type="button"
                  onClick={() => setIsStarted(false)}
                  className="btn-secondary py-2 px-4 text-[13px]"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startPlayback(activeIdx)}
                  className="btn-primary py-2 px-5 text-[13px]"
                >
                  Play ep {String(currentEpisode).padStart(2, "0")}
                </button>
              )}

              {/* Sub / Dub Pill Switcher */}
              <div className="inline-flex rounded-full border border-[var(--line)] p-0.5">
                <Link
                  href={`/anime/${anime.id}?ep=${currentEpisode}&audio=sub#player`}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                    audio === "sub"
                      ? "bg-[var(--text)] text-[var(--bg)] font-semibold"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  Sub
                </Link>
                <Link
                  href={`/anime/${anime.id}?ep=${currentEpisode}&audio=dub#player`}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                    audio === "dub"
                      ? "bg-[var(--text)] text-[var(--bg)] font-semibold"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  Dub
                </Link>
              </div>

              {currentEpisode > 1 && (
                <Link
                  href={`/anime/${anime.id}?ep=${currentEpisode - 1}&audio=${audio}#player`}
                  className="btn-secondary py-2 px-3.5 text-[13px]"
                >
                  ← Prev
                </Link>
              )}
              {currentEpisode < normalizedEpisodes.length && (
                <Link
                  href={`/anime/${anime.id}?ep=${currentEpisode + 1}&audio=${audio}#player`}
                  className="btn-secondary py-2 px-3.5 text-[13px]"
                >
                  Next →
                </Link>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isStarted && (
                <button
                  type="button"
                  onClick={handleFullscreen}
                  title="Force fullscreen player"
                  className="px-3.5 py-1.5 rounded-full border border-[var(--line)] text-[13px] text-[var(--text-2)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                >
                  Fullscreen
                </button>
              )}
              <button
                type="button"
                onClick={() => setSandboxOn((v) => !v)}
                className={`px-3.5 py-1.5 rounded-full border text-[13px] transition-colors ${
                  sandboxOn
                    ? "border-[var(--accent)] text-[var(--accent)]"
                    : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text)]"
                }`}
              >
                Shield {sandboxOn ? "on" : "off"}
              </button>
              <button
                type="button"
                onClick={() => setLightsOff((v) => !v)}
                className={`px-3.5 py-1.5 rounded-full border text-[13px] transition-colors ${
                  lightsOff
                    ? "border-[var(--accent)] text-[var(--accent)]"
                    : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text)]"
                }`}
              >
                {lightsOff ? "Lights on" : "Lights off"}
              </button>
              <button
                type="button"
                onClick={() => setTheaterMode((v) => !v)}
                className="hidden md:inline-flex px-3.5 py-1.5 rounded-full border border-[var(--line)] text-[13px] text-[var(--text-2)] hover:border-[var(--text)] transition-colors"
              >
                {theaterMode ? "Split view" : "Theater"}
              </button>
            </div>
          </div>

          {/* Inline Live Server Pills */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-[14px]">
                <span className="text-[var(--text)] font-medium">Servers</span>
                <span className="text-[var(--muted)]">{liveCount} live</span>
              </div>
              <button
                type="button"
                onClick={handleRecheck}
                disabled={probing}
                className="px-3.5 py-1.5 rounded-full border border-[var(--line)] text-[13px] text-[var(--text-2)] hover:border-[var(--text)] transition-colors disabled:opacity-50"
              >
                {probing ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {visibleServers.map(({ s: srv, idx }) => {
                const active = idx === activeIdx;
                return (
                  <button
                    key={`apill-${srv.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      setActiveIdx(idx);
                      if (isStarted) setReloadKey((k) => k + 1);
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-[13px] transition-colors ${
                      active
                        ? "border-[var(--accent)] text-[var(--text)] bg-white/[0.06]"
                        : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text-2)]"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        srv.health_status === "live"
                          ? "bg-[#8EF0B8]"
                          : srv.health_status === "protected"
                          ? "bg-[#F6DA85]"
                          : "bg-[#FF8A7A]"
                      }`}
                    />
                    <span>{srv.provider}</span>
                    {srv.latency_ms ? (
                      <span className="text-[12px] text-[var(--muted)]">
                        {srv.latency_ms}ms
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Season & Episode Queue */}
        {!theaterMode && (
          <aside className="flex flex-col border-l-0 lg:border-l lg:border-[var(--line)] lg:pl-6 h-[430px] lg:h-[520px] space-y-4">
            <div className="space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-editorial text-[26px] leading-none text-[var(--text)]">
                  {seasonsChain.length > 1
                    ? `${seasonsChain.length} seasons & parts`
                    : "Episodes"}
                </h2>
                <span className="text-[13px] text-[var(--muted)]">
                  {watchedCount}/{normalizedEpisodes.length}
                </span>
              </div>

              {seasonsChain.length > 1 && (
                <div className="flex flex-wrap gap-1.5 max-h-[68px] overflow-y-auto custom-scroll pr-1">
                  {seasonsChain.map((s) => {
                    const shortTxt = s.label.startsWith("Season ")
                      ? `S${s.label.replace("Season ", "")}`
                      : s.label;
                    return (
                      <Link
                        key={`asp-${s.id}`}
                        href={`/anime/${s.id}?ep=1&audio=${audio}#player`}
                        title={`${s.title} (${s.episodes ? `${s.episodes} ${s.episodes === 1 ? "ep" : "eps"}` : s.format})`}
                        className={`px-3 py-1 rounded-full text-[13px] border transition-colors ${
                          s.is_current
                            ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold"
                            : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--accent)]"
                        }`}
                      >
                        {shortTxt}
                        {s.episodes ? (
                          <span
                            className={`ml-1 text-[11px] ${
                              s.is_current ? "opacity-75" : "text-[var(--muted)]"
                            }`}
                          >
                            {s.episodes}
                          </span>
                        ) : (
                          <span
                            className={`ml-1 text-[10px] ${
                              s.is_current ? "opacity-70" : "text-[var(--muted)]"
                            }`}
                          >
                            TBA
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}

              <input
                type="search"
                value={epSearch}
                onChange={(e) => setEpSearch(e.target.value)}
                placeholder="Find episode..."
                aria-label="Filter episodes"
                className="w-full h-10 px-4 rounded-full bg-transparent border border-[var(--line)] text-[14px] text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />

              <div className="h-[2px] w-full bg-[var(--line)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${watchedPct}%` }}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scroll pr-1 divide-y divide-[var(--line)]">
              {filteredEpisodes.map((ep) => {
                const isCur = ep.episode_number === currentEpisode;
                const isDone = watched.includes(ep.episode_number);
                return (
                  <Link
                    key={`sq-${ep.episode_number}`}
                    href={`/anime/${anime.id}?ep=${ep.episode_number}&audio=${audio}#player`}
                    className={`group flex items-center gap-3 py-2.5 px-1.5 transition-colors ${
                      isCur ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"
                    }`}
                  >
                    <div className="relative w-16 aspect-video rounded-[8px] overflow-hidden bg-[#11151d] shrink-0 flex items-center justify-center">
                      <span className="text-[13px] font-medium text-[var(--muted)]">
                        {String(ep.episode_number).padStart(2, "0")}
                      </span>
                      {ep.thumbnail ? (
                        <img
                          src={ep.thumbnail}
                          alt={ep.name}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                          className="absolute inset-0 w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : null}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span
                          className={`text-[12px] shrink-0 ${
                            isCur ? "text-[var(--accent)] font-semibold" : "text-[var(--muted)]"
                          }`}
                        >
                          E{String(ep.episode_number).padStart(2, "0")}
                        </span>
                        <span
                          className={`text-[14px] truncate ${
                            isCur ? "text-[var(--text)] font-medium" : "text-[var(--text-2)]"
                          }`}
                        >
                          {ep.name || `Episode ${ep.episode_number}`}
                        </span>
                      </div>
                      {isCur && (
                        <div className="text-[12px] text-[var(--accent)]">Selected</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => toggleWatched(e, ep.episode_number)}
                      aria-label={isDone ? "Mark unwatched" : "Mark watched"}
                      className={`w-7 h-7 rounded-full border flex items-center justify-center text-[12px] shrink-0 transition-colors ${
                        isDone
                          ? "border-[var(--accent)] text-[var(--accent)]"
                          : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--text)] hover:text-[var(--text)]"
                      }`}
                    >
                      {isDone ? "✓" : ""}
                    </button>
                  </Link>
                );
              })}
            </div>
          </aside>
        )}
      </div>

      {/* Full Seasons & Episodes Guide */}
      <div id="episodes" className="pt-8 hairline-t space-y-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="section-heading">Seasons &amp; episodes</h2>
            <p className="text-[14px] text-[var(--muted)]">
              {currentSeasonLabel} · {normalizedEpisodes.length} episodes ·{" "}
              {watchedCount}/{normalizedEpisodes.length} watched
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={epSearch}
              onChange={(e) => setEpSearch(e.target.value)}
              placeholder="Find episode # or title..."
              className="h-10 w-52 px-4 rounded-full bg-transparent border border-[var(--line)] text-[14px] text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            {hasThumbnails && (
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
                  Numbers
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Visual Season Poster Shelf */}
        {seasonsChain.length > 1 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 gap-5">
            {seasonsChain.map((s) => (
              <Link
                key={s.id}
                href={`/anime/${s.id}?ep=1&audio=${audio}#player`}
                data-selected={s.is_current ? "true" : "false"}
                className="poster-card space-y-2.5"
              >
                <div className="poster-shell">
                  {s.poster_url ? (
                    <img
                      src={s.poster_url}
                      alt={s.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-editorial text-[24px] text-[var(--muted)]">
                      {s.label}
                    </div>
                  )}
                </div>
                <div className="space-y-0.5">
                  <div
                    className={`font-editorial text-[22px] leading-tight truncate ${
                      s.is_current ? "text-[var(--accent)]" : "text-[var(--text)]"
                    }`}
                  >
                    {s.label}
                  </div>
                  <div className="text-[13px] text-[var(--muted)] truncate">
                    {s.episodes ? `${s.episodes} ${s.episodes === 1 ? "ep" : "eps"}` : s.format}
                    {s.year ? ` · ${s.year}` : ""}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Episode Cards OR Numbered Grid */}
        {viewMode === "detailed" && hasThumbnails ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 max-h-[520px] overflow-y-auto custom-scroll pr-1">
            {filteredEpisodes.map((ep) => {
              const active = ep.episode_number === currentEpisode;
              const seen = watched.includes(ep.episode_number);
              return (
                <Link
                  key={ep.episode_number}
                  href={`/anime/${anime.id}?ep=${ep.episode_number}&audio=${audio}#player`}
                  className={`group flex items-center gap-3.5 py-3 hairline-b transition-colors ${
                    active ? "border-[var(--accent)]" : ""
                  }`}
                >
                  <div className="relative w-28 aspect-video rounded-[10px] overflow-hidden bg-[#11151d] shrink-0 flex items-center justify-center">
                    <span className="text-[13px] text-[var(--muted)]">
                      {String(ep.episode_number).padStart(2, "0")}
                    </span>
                    {ep.thumbnail ? (
                      <img
                        src={ep.thumbnail}
                        alt={ep.name}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                        className="absolute inset-0 w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[12px] text-[var(--muted)]">
                      Episode {String(ep.episode_number).padStart(2, "0")}
                      {active ? " · Selected" : ""}
                    </div>
                    <div
                      className={`text-[15px] line-clamp-1 ${
                        active
                          ? "text-[var(--accent)]"
                          : "text-[var(--text)] group-hover:text-[var(--accent)]"
                      }`}
                    >
                      {ep.name}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => toggleWatched(e, ep.episode_number)}
                      className={`text-[12px] transition-colors ${
                        seen
                          ? "text-[var(--accent)]"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {seen ? "✓ Watched" : "Mark watched"}
                    </button>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-2.5 max-h-[380px] overflow-y-auto custom-scroll pr-1">
            {filteredEpisodes.map((ep) => {
              const active = ep.episode_number === currentEpisode;
              const seen = watched.includes(ep.episode_number);
              return (
                <Link
                  key={ep.episode_number}
                  href={`/anime/${anime.id}?ep=${ep.episode_number}&audio=${audio}#player`}
                  title={ep.name}
                  className={`h-11 rounded-full border flex items-center justify-center gap-1 text-[14px] transition-colors ${
                    active
                      ? "bg-[var(--text)] border-[var(--text)] text-[var(--bg)] font-semibold"
                      : seen
                      ? "border-[var(--accent)] text-[var(--accent)]"
                      : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text)]"
                  }`}
                >
                  <span>{String(ep.episode_number).padStart(2, "0")}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* All Anime Servers List */}
      <div className="pt-8 hairline-t space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="section-heading">
              Servers ({audio === "dub" ? "Dub" : "Sub"})
            </h2>
            <p className="text-[14px] text-[var(--muted)]">
              {liveCount} live now
              {offlineCount > 0 ? ` · ${offlineCount} offline` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {offlineCount > 0 && (
              <button
                type="button"
                onClick={() => setShowOffline((v) => !v)}
                className="btn-secondary py-2 px-4 text-[13px]"
              >
                {showOffline ? "Hide offline" : `Show ${offlineCount} offline`}
              </button>
            )}
            {anime.hindi_youtube_search && (
              <a
                href={anime.hindi_youtube_search}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary py-2 px-4 text-[13px]"
              >
                Hindi Dub ↗
              </a>
            )}
            <button
              type="button"
              onClick={handleRecheck}
              disabled={probing}
              className="btn-secondary py-2 px-4 text-[13px] disabled:opacity-50"
            >
              {probing ? "Probing..." : "Recheck"}
            </button>
          </div>
        </div>

        <div className="divide-y divide-[var(--line)] border-t border-b border-[var(--line)]">
          {visibleServers.map(({ s: srv, idx }) => {
            const active = idx === activeIdx;
            const offline = srv.health_status === "offline";
            return (
              <div
                key={`${srv.id}-${idx}`}
                className={`py-3.5 px-2 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                  active ? "bg-white/[0.03]" : ""
                } ${offline ? "opacity-55" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className="text-left flex-1 min-w-[200px] space-y-0.5"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[15px] font-medium text-[var(--text)]">
                      {srv.provider}
                    </span>
                    <HealthDot status={srv.health_status} latencyMs={srv.latency_ms} />
                  </div>
                  <div className="text-[13px] text-[var(--muted)]">
                    {srv.label}
                    {srv.tag ? ` · ${srv.tag}` : ""}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => startPlayback(idx)}
                  className={
                    active && isStarted
                      ? "btn-secondary py-2 px-4 text-[13px] border-[var(--accent)] text-[var(--accent)]"
                      : offline
                      ? "btn-secondary py-2 px-4 text-[13px]"
                      : "btn-primary py-2 px-4 text-[13px]"
                  }
                >
                  {active && isStarted ? "Playing" : "Play"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
