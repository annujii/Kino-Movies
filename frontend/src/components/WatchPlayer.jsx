"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { API_BASE } from "@/lib/constants";
import { addToHistory, getPreferredServer, setPreferredServer } from "@/lib/storage";
import { useUi } from "./UiProvider";
import EpisodeSidebar from "./EpisodeSidebar";
import SeasonEpisodePicker from "./SeasonEpisodePicker";

function isUpcomingEpisode(ep) {
  if (!ep) return false;
  const nameClean = String(ep.name || "").trim().toUpperCase();
  if (nameClean === "TBA") return true;
  if (ep.air_date && /^\d{4}-\d{2}-\d{2}$/.test(ep.air_date)) {
    const today = new Date().toISOString().slice(0, 10);
    if (ep.air_date > today) return true;
  }
  return false;
}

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

export default function WatchPlayer({
  item,
  servers = [],
  season = 1,
  episode = 1,
  seasons = [],
  initialEpisodes = [],
  episodeCount = 0,
  currentEpisodeTitle = "",
  collection = null,
  recommendations = [],
  episodeGroups = [],
  selectedLang = "",
  initialServerIdx = 0,
  children = null,
}) {
  const router = useRouter();
  const { notify } = useUi();
  const [serverList, setServerList] = useState(servers);
  const [activeIdx, setActiveIdx] = useState(() => {
    if (initialServerIdx >= 0 && initialServerIdx < servers.length) return initialServerIdx;
    return 0;
  });
  const [isStarted, setIsStarted] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(false);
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
  const [theaterMode, setTheaterMode] = useState(false);
  const [lightsOff, setLightsOff] = useState(false);
  const [probing, setProbing] = useState(false);
  const [showOffline, setShowOffline] = useState(false);
  const [showAllServers, setShowAllServers] = useState(false);
  const [activeLang, setActiveLang] = useState(
    selectedLang || (item?.original_language === "hi" ? "Hindi" : "")
  );
  const [switchingLang, setSwitchingLang] = useState(false);

  // Shared synced season state + single episode cache across EpisodeSidebar & SeasonEpisodePicker (zero duplicate fetches!)
  const [viewSeason, setViewSeason] = useState(season);
  const [sharedEpisodes, setSharedEpisodes] = useState(initialEpisodes);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const seasonCacheRef = useRef(
    new Map(initialEpisodes.length > 0 ? [[season, initialEpisodes]] : [])
  );

  useEffect(() => {
    setViewSeason(season);
    if (initialEpisodes.length > 0) {
      seasonCacheRef.current.set(season, initialEpisodes);
      setSharedEpisodes(initialEpisodes);
    }
  }, [item?.id, season, initialEpisodes]);

  const handleSelectViewSeason = async (nextSeason) => {
    setViewSeason(nextSeason);
    if (seasonCacheRef.current.has(nextSeason)) {
      setSharedEpisodes(seasonCacheRef.current.get(nextSeason));
      setSeasonLoading(false);
      return;
    }
    setSeasonLoading(true);
    try {
      const qs = item?.imdb_id ? `?imdb_id=${encodeURIComponent(item.imdb_id)}` : "";
      const res = await fetch(`${API_BASE}/api/tv/${item.id}/season/${nextSeason}${qs}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const eps = data.episodes || [];
      seasonCacheRef.current.set(nextSeason, eps);
      setSharedEpisodes(eps);
    } catch {
      const meta = seasons.find((s) => s.season_number === nextSeason);
      const count = meta?.episode_count || 0;
      const fallback = Array.from({ length: count }, (_, i) => ({
        episode_number: i + 1,
        name: `Episode ${i + 1}`,
        overview: "",
        runtime: null,
        still_url: null,
      }));
      seasonCacheRef.current.set(nextSeason, fallback);
      setSharedEpisodes(fallback);
    } finally {
      setSeasonLoading(false);
    }
  };

  const currentEpMeta = useMemo(
    () => initialEpisodes.find((ep) => ep.episode_number === episode) || null,
    [initialEpisodes, episode]
  );
  const currentEpUpcoming = item?.media_type === "tv" && isUpcomingEpisode(currentEpMeta);

  const verifiedLangs = useMemo(
    () => (Array.isArray(item?.verified_languages) ? item.verified_languages : []),
    [item]
  );

  const availableLangOptions = useMemo(() => {
    const out = [];
    const seen = new Set();
    const push = (val) => {
      if (!val || typeof val !== "string") return;
      const clean = val.trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    };
    verifiedLangs.forEach(push);
    if (item?.language_name) push(item.language_name);
    (item?.languages || []).forEach(push);
    return out.slice(0, 6);
  }, [item, verifiedLangs]);

  const isVerifiedLang = (lang) =>
    verifiedLangs.some((v) => v.toLowerCase() === String(lang || "").toLowerCase());

  async function handleSelectLanguage(lang) {
    if (switchingLang) return;
    const nextLang = lang === activeLang ? "" : lang;
    setActiveLang(nextLang);
    setSwitchingLang(true);

    try {
      const qs = new URLSearchParams({
        season: String(season),
        episode: String(episode),
      });
      if (nextLang) qs.set("preferred_lang", nextLang);
      const res = await fetch(`${API_BASE}/api/streams/${item.media_type}/${item.id}?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.servers) && data.servers.length > 0) {
          setServerList(data.servers);
          setActiveIdx(0);
          if (isStarted) {
            setReloadKey((k) => k + 1);
          }
          const topSrv = data.servers[0];
          const isExact = Boolean(topSrv?.is_custom && topSrv?.lang_targeted);
          notify(
            nextLang
              ? isExact
                ? `Switched to verified ${nextLang} stream: ${topSrv.label} (${topSrv.provider})`
                : `Sorted multi-audio servers first for ${nextLang} — switch Audio inside player if available`
              : `Showing default fastest servers — ${topSrv.label} (${topSrv.provider})`,
            isExact ? "success" : "info"
          );
        }
      }
      const url = new URL(window.location.href);
      if (nextLang) url.searchParams.set("lang", nextLang);
      else url.searchParams.delete("lang");
      window.history.replaceState({}, "", url.toString());
    } catch {
      notify("Could not update language servers right now.", "info");
    } finally {
      setSwitchingLang(false);
    }
  }

  // Keyboard shortcuts: L = Lights, T = Theater, Esc = Lights On
  useEffect(() => {
    function onKey(e) {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "l") setLightsOff((v) => !v);
      else if (key === "t") setTheaterMode((v) => !v);
      else if (key === "escape" && lightsOff) setLightsOff(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightsOff]);

  useEffect(() => {
    setServerList(servers);
  }, [servers]);

  // Reset to poster state when switching TV episode/season so nothing auto-plays unexpectedly
  useEffect(() => {
    setIsStarted(false);
    setLoading(false);
  }, [item?.id, season, episode]);

  const restoredPrefRef = useRef(false);
  // Restore preferred server once on client mount ONLY when no explicit language target is active
  useEffect(() => {
    if (restoredPrefRef.current || serverList.length === 0) return;
    restoredPrefRef.current = true;
    if (initialServerIdx > 0 || activeLang) return;
    const savedId = getPreferredServer();
    if (!savedId) return;
    const foundIdx = serverList.findIndex((s) => s.id === savedId && s.health_status !== "offline");
    if (foundIdx >= 0) {
      setActiveIdx(foundIdx);
    }
  }, [initialServerIdx, activeLang, serverList]);

  const activeServer = useMemo(
    () => serverList[activeIdx] || serverList[0] || null,
    [serverList, activeIdx]
  );

  const liveCount = useMemo(
    () => serverList.filter((s) => s.health_status === "live").length,
    [serverList]
  );
  const offlineCount = useMemo(
    () => serverList.filter((s) => s.health_status === "offline").length,
    [serverList]
  );

  const visibleServers = useMemo(() => {
    if (showOffline || offlineCount === 0) return serverList.map((s, idx) => ({ s, idx }));
    const activeOnes = serverList
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => s.health_status !== "offline");
    return activeOnes.length > 0 ? activeOnes : serverList.map((s, idx) => ({ s, idx }));
  }, [serverList, showOffline, offlineCount]);

  useEffect(() => {
    if (!isStarted) return;
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 3500);
    return () => clearTimeout(t);
  }, [isStarted, activeIdx, reloadKey, activeServer?.url]);

  function startPlayback(idx = activeIdx) {
    const chosen = serverList[idx] || serverList[0];
    if (!chosen) return;
    setActiveIdx(idx);
    if (chosen.id) setPreferredServer(chosen.id);
    setIsStarted(true);
    setReloadKey((k) => k + 1);
    addToHistory(item, { season, episode, serverId: chosen.id });
    notify(`Launching ${chosen.label} — ${chosen.provider}`, "success");
  }

  function stopPlayback() {
    setIsStarted(false);
    setLoading(false);
    notify("Player closed", "info");
  }

  function selectServer(idx, autoStart = false) {
    setActiveIdx(idx);
    const chosen = serverList[idx];
    if (chosen?.id) setPreferredServer(chosen.id);
    if (isStarted || autoStart) {
      setIsStarted(true);
      setReloadKey((k) => k + 1);
      addToHistory(item, { season, episode, serverId: chosen?.id || "" });
      if (chosen) notify(`Switched to ${chosen.label} — ${chosen.provider}`, "info");
    } else if (chosen) {
      notify(`${chosen.label} selected — click Play when ready`, "info");
    }
  }

  function handleNextServer() {
    if (serverList.length <= 1) return;
    const healthyIdxs = serverList
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s.health_status !== "offline")
      .map(({ i }) => i);
    const pool = healthyIdxs.length > 1 ? healthyIdxs : serverList.map((_, i) => i);
    const curPos = pool.indexOf(activeIdx);
    const nextIdx = pool[(curPos + 1) % pool.length];
    selectServer(nextIdx, true);
  }

  async function handleRecheckHealth() {
    if (probing) return;
    setProbing(true);
    try {
      const streamRes = await fetch(
        `${API_BASE}/api/streams/${item.media_type}/${item.id}?season=${season}&episode=${episode}&preferred_lang=${encodeURIComponent(activeLang)}`
      );
      if (streamRes.ok) {
        const streamData = await streamRes.json();
        if (streamData.servers?.length) {
          setServerList(streamData.servers);
          setActiveIdx(0);
        }
      }
      notify("Latest auto-checked server list loaded.", "success");
    } catch {
      notify("Could not refresh servers right now.", "info");
    } finally {
      setProbing(false);
    }
  }

  const backdrop = item?.backdrop_hd || item?.backdrop_url || item?.poster_hd || item?.poster_url;
  const playLabel =
    item?.media_type === "tv"
      ? `S${String(season).padStart(2, "0")} · E${String(episode).padStart(2, "0")}${currentEpisodeTitle ? ` — ${currentEpisodeTitle}` : ""}`
      : item?.title || "Watch now";

  const langSuffix = activeLang ? `&lang=${encodeURIComponent(activeLang)}` : "";
  const activeSeasonMeta = seasons.find((s) => s.season_number === season);
  const maxEpInSeason = episodeCount || activeSeasonMeta?.episode_count || 999;
  const nextSeasonMeta = seasons.find((s) => s.season_number === season + 1);
  const prevSeasonMeta = seasons.find((s) => s.season_number === season - 1);

  const prevEpHref =
    episode > 1
      ? `/watch/tv/${item?.id}?s=${season}&e=${episode - 1}${langSuffix}#player`
      : prevSeasonMeta
      ? `/watch/tv/${item?.id}?s=${prevSeasonMeta.season_number}&e=${prevSeasonMeta.episode_count || 1}${langSuffix}#player`
      : null;

  const nextEpHref =
    episode < maxEpInSeason
      ? `/watch/tv/${item?.id}?s=${season}&e=${episode + 1}${langSuffix}#player`
      : nextSeasonMeta
      ? `/watch/tv/${item?.id}?s=${nextSeasonMeta.season_number}&e=1${langSuffix}#player`
      : null;

  const collectionParts = collection?.parts || [];
  const currentPartIdx = collectionParts.findIndex((p) => String(p.id) === String(item?.id));
  const prevPart = currentPartIdx > 0 ? collectionParts[currentPartIdx - 1] : null;
  const nextPart =
    currentPartIdx >= 0 && currentPartIdx < collectionParts.length - 1
      ? collectionParts[currentPartIdx + 1]
      : null;

  const hasPartsOrSeasons =
    (item?.media_type === "tv" && seasons.length > 0) || collectionParts.length > 1;

  const sandboxProps = sandboxOn
    ? {
        sandbox:
          "allow-scripts allow-same-origin allow-forms allow-presentation allow-orientation-lock allow-pointer-lock",
      }
    : {};

  return (
    <section id="player" className={`space-y-12 ${theaterMode || lightsOff ? "relative z-[60]" : ""}`}>
      {lightsOff && (
        <div
          aria-hidden="true"
          onClick={() => setLightsOff(false)}
          className="fixed inset-0 z-[55] bg-black/92 backdrop-blur-sm cursor-pointer"
        />
      )}

      {/* Split-Theater Grid */}
      <div
        className={`relative z-[60] grid gap-6 items-start ${
          theaterMode
            ? "grid-cols-1"
            : "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]"
        }`}
      >
        <div className="min-w-0 space-y-4">
          {/* Player Stage (Zero Auto-Play) */}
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
                {backdrop && (
                  <img
                    src={backdrop}
                    alt={item?.title || "Poster"}
                    className="absolute inset-0 w-full h-full object-cover opacity-35 transition-transform duration-700 group-hover:scale-105"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(7,9,13,0.45) 0%, rgba(7,9,13,0.72) 55%, rgba(7,9,13,0.92) 100%)",
                  }}
                />
                <div className="relative z-10 flex flex-col items-center gap-5 max-w-lg">
                  <button
                    type="button"
                    onClick={() => startPlayback(activeIdx)}
                    aria-label={`Play ${playLabel}`}
                    className="flex items-center justify-center w-20 h-20 rounded-full bg-[var(--text)] text-[var(--bg)] hover:scale-105 transition-transform"
                  >
                    <svg className="w-8 h-8 ml-1" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z" />
                    </svg>
                  </button>

                  <div className="space-y-1.5">
                    <h3 className="font-editorial text-[28px] sm:text-[36px] leading-tight text-[var(--text)]">
                      {playLabel}
                    </h3>
                    <p className="text-[14px] text-[var(--muted)]">
                      {currentEpUpcoming
                        ? `Upcoming episode${currentEpMeta?.air_date ? ` · Scheduled ${currentEpMeta.air_date}` : ""} — may not be available yet.`
                        : `${
                            activeLang
                              ? `${isVerifiedLang(activeLang) ? "Verified audio" : "Audio priority"}: ${activeLang} · `
                              : ""
                          }Ready: ${activeServer ? `${activeServer.provider}` : "Select a server"}${
                            activeServer?.latency_ms ? ` · ${activeServer.latency_ms}ms` : ""
                          } · ${liveCount} live servers`}
                    </p>
                  </div>
                </div>
              </div>
            ) : activeServer ? (
              <>
                {loading && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[var(--bg)]/94 text-center gap-3 px-4">
                    <div className="w-8 h-8 rounded-full border-2 border-[var(--line)] border-t-[var(--accent)] animate-spin" />
                    <div className="text-[14px] text-[var(--text-2)]">
                      Connecting to {activeServer.provider}...
                    </div>
                    <button
                      type="button"
                      onClick={handleNextServer}
                      className="btn-secondary !py-1.5 !px-3.5 !text-[12.5px] mt-1"
                    >
                      Slow? Try next server →
                    </button>
                  </div>
                )}
                <iframe
                  key={`${activeServer.id}-${season}-${episode}-${reloadKey}-${sandboxOn ? "sb" : "free"}`}
                  src={activeServer.url}
                  title={`${item.title} - ${activeServer.name}`}
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen *; picture-in-picture; encrypted-media; accelerometer; gyroscope; screen-wake-lock"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  onLoad={() => setLoading(false)}
                  {...sandboxProps}
                />
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-[var(--muted)] p-6 text-center gap-2">
                <p className="card-title">No streaming server available</p>
                <p className="text-[14px]">Please check back later or reload the page.</p>
              </div>
            )}
          </div>

          {/* Flat Single-Row Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 hairline-b">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {isStarted ? (
                <>
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="btn-secondary py-2 px-3.5 text-[13px]"
                  >
                    Reload
                  </button>
                  <button
                    type="button"
                    onClick={handleNextServer}
                    className="btn-secondary py-2 px-3.5 text-[13px] border-[var(--accent)] text-[var(--accent)]"
                  >
                    Next live →
                  </button>
                  <button
                    type="button"
                    onClick={stopPlayback}
                    className="btn-secondary py-2 px-3.5 text-[13px]"
                  >
                    Close
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => startPlayback(activeIdx)}
                  className="btn-primary py-2 px-5 text-[13px]"
                >
                  Play now
                </button>
              )}

              {item?.media_type === "tv" && (
                <>
                  {prevEpHref && (
                    <Link href={prevEpHref} className="btn-secondary py-2 px-3.5 text-[13px]">
                      ← Prev
                    </Link>
                  )}
                  {nextEpHref && (
                    <Link href={nextEpHref} className="btn-secondary py-2 px-3.5 text-[13px]">
                      Next ep →
                    </Link>
                  )}
                </>
              )}

              {item?.media_type === "movie" && collectionParts.length > 1 && (
                <>
                  {prevPart && (
                    <Link
                      href={`/watch/movie/${prevPart.id}#player`}
                      className="btn-secondary py-2 px-3.5 text-[13px]"
                    >
                      ← Prev part
                    </Link>
                  )}
                  {nextPart && (
                    <Link
                      href={`/watch/movie/${nextPart.id}#player`}
                      className="btn-secondary py-2 px-3.5 text-[13px]"
                    >
                      Next part →
                    </Link>
                  )}
                </>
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
                title="Blocks aggressive popups inside embeds."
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
                title="Shortcut: L"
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
                title="Shortcut: T"
                className="hidden md:inline-flex px-3.5 py-1.5 rounded-full border border-[var(--line)] text-[13px] text-[var(--text-2)] hover:border-[var(--text)] transition-colors"
              >
                {theaterMode ? "Split view" : "Theater"}
              </button>
            </div>
          </div>

          {/* Open Audio + Inline Server Switcher */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-medium text-[var(--text)] mr-1">
                  Servers
                </span>
                <span className="text-[13px] text-[var(--muted)] mr-2">
                  {liveCount} live
                </span>

                {availableLangOptions.map((lang) => {
                  const isSelected = activeLang.toLowerCase() === lang.toLowerCase();
                  const isVerified = isVerifiedLang(lang);
                  const isOriginal =
                    item?.language_name &&
                    item.language_name.toLowerCase() === lang.toLowerCase();
                  const clickable = verifiedLangs.length > 0 || availableLangOptions.length > 1;
                  if (!clickable) {
                    return (
                      <span
                        key={lang}
                        title="Original spoken audio"
                        className="px-3 py-1 rounded-full border border-[var(--line)] text-[12px] text-[var(--text-2)]"
                      >
                        {lang}
                        {isOriginal ? " (Original)" : ""}
                      </span>
                    );
                  }
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => handleSelectLanguage(lang)}
                      disabled={switchingLang}
                      className={`px-3 py-1 rounded-full text-[12px] border transition-colors ${
                        isSelected
                          ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold"
                          : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--accent)]"
                      }`}
                    >
                      {isVerified ? "✓ " : ""}
                      {lang}
                    </button>
                  );
                })}

                {item?.language_name?.toLowerCase() !== "hindi" && !isVerifiedLang("Hindi") && (
                  <button
                    type="button"
                    onClick={() => handleSelectLanguage("Hindi")}
                    disabled={switchingLang}
                    className={`px-3 py-1 rounded-full text-[12px] border transition-colors ${
                      activeLang.toLowerCase() === "hindi"
                        ? "border-[var(--accent)] text-[var(--accent)]"
                        : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--text-2)] hover:text-[var(--text)]"
                    }`}
                  >
                    {activeLang.toLowerCase() === "hindi"
                      ? "✓ Multi-audio first"
                      : "Try multi-audio"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRecheckHealth}
                  disabled={probing}
                  className="px-3.5 py-1.5 rounded-full border border-[var(--line)] text-[13px] text-[var(--text-2)] hover:border-[var(--text)] transition-colors disabled:opacity-50"
                >
                  {probing ? "Refreshing..." : "Refresh"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllServers((v) => !v)}
                  className="px-3.5 py-1.5 rounded-full border border-[var(--line)] text-[13px] text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
                >
                  {showAllServers ? "Compact" : `All ${visibleServers.length}`}
                </button>
              </div>
            </div>

            {!showAllServers && (
              <div className="flex flex-wrap items-center gap-2">
                {visibleServers.slice(0, 5).map(({ s: srv, idx }) => {
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={`pill-${srv.id}-${idx}`}
                      type="button"
                      onClick={() => selectServer(idx, isStarted)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-[13px] transition-colors ${
                        isActive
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
            )}

            {showAllServers && (
              <div className="space-y-3 pt-2 hairline-t">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--muted)]">
                  <span>
                    Third-party players manage their own internal audio tracks in their settings menu.
                  </span>
                  {offlineCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowOffline((v) => !v)}
                      className="px-3 py-1 rounded-full border border-[var(--line)] text-[12px] text-[var(--text-2)] hover:border-[var(--text)]"
                    >
                      {showOffline ? `Hide ${offlineCount} offline` : `Show ${offlineCount} offline`}
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[var(--line)] border-t border-b border-[var(--line)]">
                  {visibleServers.map(({ s: srv, idx }) => {
                    const isActive = idx === activeIdx;
                    const isOffline = srv.health_status === "offline";
                    return (
                      <div
                        key={`${srv.id}-${idx}`}
                        className={`py-3 px-2 flex flex-wrap items-center justify-between gap-3 ${
                          isActive ? "bg-white/[0.03]" : ""
                        } ${isOffline ? "opacity-55" : ""}`}
                      >
                        <button
                          type="button"
                          onClick={() => selectServer(idx, false)}
                          className="text-left flex-1 min-w-[200px] space-y-0.5"
                        >
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-[14px] font-medium text-[var(--text)]">
                              {srv.provider}
                            </span>
                            <HealthDot status={srv.health_status} latencyMs={srv.latency_ms} />
                            {srv.lang_targeted && srv.lang_hint && srv.is_custom && (
                              <span className="text-[12px] text-[var(--accent)]">
                                ✓ {srv.lang_hint}
                              </span>
                            )}
                          </div>
                          <div className="text-[12px] text-[var(--muted)]">
                            {srv.label}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => startPlayback(idx)}
                          className={
                            isActive && isStarted
                              ? "btn-secondary py-1.5 px-4 text-[13px] border-[var(--accent)] text-[var(--accent)]"
                              : "btn-primary py-1.5 px-4 text-[13px]"
                          }
                        >
                          {isActive && isStarted ? "Playing" : "Play"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar (hidden in Theater Mode) */}
        {!theaterMode && (
          <EpisodeSidebar
            item={item}
            season={season}
            episode={episode}
            seasons={seasons}
            initialEpisodes={initialEpisodes}
            viewSeason={viewSeason}
            onViewSeasonChange={handleSelectViewSeason}
            sharedEpisodes={sharedEpisodes}
            sharedLoading={seasonLoading}
            collection={collection}
            selectedLang={activeLang}
            recommendations={recommendations}
          />
        )}
      </div>

      {item?.media_type === "tv" && seasons.length > 0 && (
        <SeasonEpisodePicker
          tmdbId={item.id}
          seasons={seasons}
          activeSeason={season}
          activeEpisode={episode}
          initialEpisodes={initialEpisodes}
          viewSeason={viewSeason}
          onViewSeasonChange={handleSelectViewSeason}
          sharedEpisodes={sharedEpisodes}
          sharedLoading={seasonLoading}
          selectedLang={activeLang}
          episodeGroups={episodeGroups}
        />
      )}

      {hasPartsOrSeasons && children}
    </section>
  );
}
