import { API_BASE } from "./constants";

const DEFAULT_TIMEOUT_MS = 10000;

async function safeFetchJson(path, { timeoutMs = DEFAULT_TIMEOUT_MS, revalidate = 0 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const url = `${API_BASE}${path}`;

  try {
    // Caching is handled cleanly by FastAPI (15-30m RAM + 24h stale) and CDN Cache-Control headers
    const options = { cache: "no-store", signal: controller.signal };

    const res = await fetch(url, options);
    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      try {
        const errBody = await res.json();
        if (errBody?.detail) detail = String(errBody.detail);
      } catch {
        // ignore JSON parse error
      }
      return { data: null, error: detail, status: res.status };
    }
    const data = await res.json();
    return { data, error: null, status: res.status };
  } catch (err) {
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
  }
}

export async function fetchCatalog(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "" && v !== "all") {
      qs.set(k, String(v).trim());
    }
  });
  if (!qs.has("page")) qs.set("page", "1");

  const { data, error } = await safeFetchJson(`/api/catalog?${qs.toString()}`, { revalidate: 60 });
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

  const { data, error } = await safeFetchJson(`/api/latest?${qs.toString()}`, { revalidate: 60 });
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
  const { data } = await safeFetchJson("/api/sync/status", { timeoutMs: 4000 });
  return data;
}

export async function fetchGenres() {
  const { data } = await safeFetchJson("/api/genres", { revalidate: 3600 });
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
    revalidate: includeStreams ? 0 : 600,
  });
}

export async function fetchAnimeCatalog({ category = "trending", page = 1 } = {}) {
  const qs = new URLSearchParams({ category, page: String(page) });
  const { data } = await safeFetchJson(`/api/anime/catalog?${qs.toString()}`, {
    revalidate: 120,
    timeoutMs: 8000,
  });
  return data?.items || [];
}

export async function fetchHealth() {
  const { data } = await safeFetchJson("/api/health", { timeoutMs: 4000 });
  return data;
}
