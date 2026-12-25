import { API_BASE } from "./constants";

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_MEM_CACHE = 200;

// Lightweight in-isolate cache + single-flight deduplication (huge speedup on Cloudflare Workers & SSR!)
const memCache = (globalThis.__SH_API_CACHE ??= new Map());
const inflightMap = (globalThis.__SH_API_INFLIGHT ??= new Map());

function cacheGet(key) {
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() < entry.expiresAt) return entry.data;
  return null;
}

function cacheGetStale(key) {
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.storedAt < 3600000) return entry.data;
  return null;
}

function cacheSet(key, data, ttlMs) {
  if (!ttlMs || ttlMs <= 0) return;
  if (memCache.size >= MAX_MEM_CACHE) {
    const oldestKey = memCache.keys().next().value;
    if (oldestKey) memCache.delete(oldestKey);
  }
  const now = Date.now();
  memCache.set(key, { data, storedAt: now, expiresAt: now + ttlMs });
}

async function safeFetchJson(path, { timeoutMs = DEFAULT_TIMEOUT_MS, revalidate = 0 } = {}) {
  const cacheTtlMs = revalidate > 0 ? revalidate * 1000 : 0;
  const cacheKey = `${API_BASE}${path}`;

  if (cacheTtlMs > 0) {
    const hit = cacheGet(cacheKey);
    if (hit) return { data: hit, error: null, status: 200 };
    const existing = inflightMap.get(cacheKey);
    if (existing) return existing;
  }

  const run = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const url = `${API_BASE}${path}`;

    try {
      const res = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (!res.ok) {
        let detail = `Request failed (${res.status})`;
        try {
          const errBody = await res.json();
          if (errBody?.detail) detail = String(errBody.detail);
        } catch {
          // ignore JSON parse error
        }
        const stale = cacheTtlMs > 0 ? cacheGetStale(cacheKey) : null;
        if (stale) return { data: stale, error: null, status: 200 };
        return { data: null, error: detail, status: res.status };
      }
      const data = await res.json();
      if (cacheTtlMs > 0) cacheSet(cacheKey, data, cacheTtlMs);
      return { data, error: null, status: res.status };
    } catch (err) {
      const stale = cacheTtlMs > 0 ? cacheGetStale(cacheKey) : null;
      if (stale) return { data: stale, error: null, status: 200 };
      const isTimeout = err?.name === "AbortError";
      return {
        data: null,
        error: isTimeout
          ? "Server response timed out. Please try again."
          : "Backend API is unreachable. Ensure FastAPI server is running.",
        status: isTimeout ? 504 : 503,
      };
    } finally {
      clearTimeout(timer);
      if (cacheTtlMs > 0) inflightMap.delete(cacheKey);
    }
  })();

  if (cacheTtlMs > 0) inflightMap.set(cacheKey, run);
  return run;
}

export async function fetchHome() {
  const { data, error } = await safeFetchJson("/api/home", {
    revalidate: 180,
    timeoutMs: 12000,
  });
  return { data, error };
}

export async function fetchCatalog(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "" && v !== "all") {
      qs.set(k, String(v).trim());
    }
  });
  if (!qs.has("page")) qs.set("page", "1");

  const ttl = params.q ? 60 : 180;
  const { data, error } = await safeFetchJson(`/api/catalog?${qs.toString()}`, { revalidate: ttl });
  if (!data) {
    return {
      items: [],
      page: Number(params.page || 1),
      total_pages: 1,
      total_results: 0,
      error,
    };
  }
  return {
    items: data.items || [],
    page: data.page || 1,
    total_pages: data.total_pages || 1,
    total_results: data.total_results || (data.items ? data.items.length : 0),
    error: null,
  };
}

export async function fetchLatest({ media_type = "all", language = "", page = 1 } = {}) {
  const qs = new URLSearchParams();
  if (media_type && media_type !== "all") qs.set("media_type", media_type);
  if (language) qs.set("language", language);
  qs.set("page", String(page));

  const { data, error } = await safeFetchJson(`/api/latest?${qs.toString()}`, { revalidate: 180 });
  if (!data) {
    return {
      items: [],
      page: Number(page || 1),
      total_pages: 1,
      total_results: 0,
      last_sync_at: null,
      error,
    };
  }
  return {
    items: data.items || [],
    page: data.page || 1,
    total_pages: data.total_pages || 1,
    total_results: data.total_results || (data.items ? data.items.length : 0),
    last_sync_at: data.last_sync_at || null,
    error: null,
  };
}

export async function fetchSyncStatus() {
  const { data } = await safeFetchJson("/api/sync/status", { timeoutMs: 4000, revalidate: 60 });
  return data;
}

export async function fetchGenres() {
  const { data } = await safeFetchJson("/api/genres", { revalidate: 600 });
  return data?.all || [];
}

export async function fetchDetails(mediaType, id, { includeStreams = false, season = 1, episode = 1, preferredLang = "" } = {}) {
  const qs = new URLSearchParams();
  if (includeStreams) {
    qs.set("include_streams", "true");
    qs.set("season", String(season));
    qs.set("episode", String(episode));
    if (preferredLang) qs.set("preferred_lang", preferredLang);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return safeFetchJson(`/api/details/${encodeURIComponent(mediaType)}/${encodeURIComponent(id)}${suffix}`, {
    revalidate: includeStreams ? 60 : 300,
  });
}

export async function fetchAnimeCatalog({ category = "trending", page = 1 } = {}) {
  const qs = new URLSearchParams({ category, page: String(page) });
  const { data } = await safeFetchJson(`/api/anime/catalog?${qs.toString()}`, {
    revalidate: 240,
    timeoutMs: 8000,
  });
  return data?.items || [];
}

export async function fetchHealth() {
  const { data } = await safeFetchJson("/api/health", { timeoutMs: 4000 });
  return data;
}
