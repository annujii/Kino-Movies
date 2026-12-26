import { recordInterest } from "./consent";

const WATCHLIST_KEY = "streamhub_watchlist_v1";
const HISTORY_KEY = "streamhub_history_v1";
const SERVER_KEY = "streamhub_preferred_server_v1";
const MAX_HISTORY = 20;

function readJson(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event("streamhub-storage"));
  } catch {
    // ignore quota errors
  }
}

export function getWatchlist() {
  const list = readJson(WATCHLIST_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function isInWatchlist(mediaType, id) {
  return getWatchlist().some((x) => x.media_type === mediaType && String(x.id) === String(id));
}

export function toggleWatchlist(item) {
  if (!item || !item.id) return false;
  const list = getWatchlist();
  const keyType = item.media_type || "movie";
  const exists = list.some((x) => x.media_type === keyType && String(x.id) === String(item.id));
  if (exists) {
    const next = list.filter((x) => !(x.media_type === keyType && String(x.id) === String(item.id)));
    writeJson(WATCHLIST_KEY, next);
    return false;
  }
  const entry = {
    id: item.id,
    media_type: keyType,
    title: item.title,
    year: item.year || "",
    poster_url: item.poster_url || null,
    rating: item.rating || 0,
    primary_genre: item.primary_genre || (item.genres && item.genres[0]) || (keyType === "tv" ? "Series" : "Movie"),
    audio_tags: item.audio_tags || [],
    quality_badge: item.quality_badge || "HD STREAM",
    added_at: Date.now(),
  };
  writeJson(WATCHLIST_KEY, [entry, ...list].slice(0, 100));
  recordInterest({
    genre: entry.primary_genre,
    language: item.language_name || (Array.isArray(item.audio_tags) ? item.audio_tags[0] : ""),
    mediaType: keyType,
  });
  return true;
}

export function getHistory() {
  const list = readJson(HISTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function addToHistory(item, { season = 1, episode = 1, serverId = "" } = {}) {
  if (!item || !item.id) return;
  const keyType = item.media_type || "movie";
  const list = getHistory().filter((x) => !(x.media_type === keyType && String(x.id) === String(item.id)));
  const entry = {
    id: item.id,
    media_type: keyType,
    title: item.title,
    year: item.year || "",
    poster_url: item.poster_url || null,
    rating: item.rating || 0,
    primary_genre: item.primary_genre || (item.genres && item.genres[0]) || (keyType === "tv" ? "Series" : "Movie"),
    season: keyType === "tv" ? Number(season || 1) : 1,
    episode: keyType === "tv" ? Number(episode || 1) : 1,
    serverId: serverId || "",
    watched_at: Date.now(),
  };
  writeJson(HISTORY_KEY, [entry, ...list].slice(0, MAX_HISTORY));
  recordInterest({
    genre: entry.primary_genre,
    language: item.language_name || (Array.isArray(item.audio_tags) ? item.audio_tags[0] : ""),
    mediaType: keyType,
  });
}

export function removeFromHistory(mediaType, id) {
  const next = getHistory().filter((x) => !(x.media_type === mediaType && String(x.id) === String(id)));
  writeJson(HISTORY_KEY, next);
}

export function clearHistory() {
  writeJson(HISTORY_KEY, []);
}

export function getPreferredServer() {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SERVER_KEY) || "";
  } catch {
    return "";
  }
}

export function setPreferredServer(serverId) {
  if (typeof window === "undefined" || !serverId) return;
  try {
    window.localStorage.setItem(SERVER_KEY, String(serverId));
  } catch {
    // ignore
  }
}
