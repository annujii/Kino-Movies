import { fetchAnimeCatalog, fetchCatalog } from "@/lib/api";
import { LANGUAGES, POPULAR_GENRES, SITE_URL } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function sitemap() {
  const now = new Date();
  const staticRoutes = [
    { path: "", priority: 1.0, freq: "daily" },
    { path: "/latest", priority: 0.95, freq: "hourly" },
    { path: "/movies", priority: 0.9, freq: "daily" },
    { path: "/series", priority: 0.9, freq: "daily" },
    { path: "/anime", priority: 0.9, freq: "daily" },
    { path: "/trending", priority: 0.88, freq: "daily" },
    { path: "/roulette", priority: 0.85, freq: "weekly" },
    { path: "/catalog", priority: 0.82, freq: "daily" },
    { path: "/watchlist", priority: 0.6, freq: "monthly" },
    { path: "/privacy", priority: 0.4, freq: "monthly" },
  ];

  const langRoutes = LANGUAGES.map((l) => ({
    path: `/language/${l.slug}`,
    priority: l.slug === "hindi" || l.slug === "korean" ? 0.9 : 0.78,
    freq: "daily",
  }));

  const genreRoutes = POPULAR_GENRES.map((g) => ({
    path: `/genre/${g.slug}`,
    priority: 0.78,
    freq: "daily",
  }));

  const dynamicEntries = [];
  const seen = new Set();

  // Safely enrich sitemap with live trending Movies, Series, Hindi hits & Anime
  try {
    const [trending, hindi, anime] = await Promise.all([
      fetchCatalog({ category: "trending", page: 1 }),
      fetchCatalog({ language: "hindi", page: 1 }),
      fetchAnimeCatalog({ category: "trending", page: 1 }),
    ]);

    for (const item of [...(trending?.items || []), ...(hindi?.items || [])]) {
      if (!item?.id || !item?.media_type) continue;
      const route = `/watch/${item.media_type}/${item.id}`;
      if (seen.has(route)) continue;
      seen.add(route);
      dynamicEntries.push({
        path: route,
        priority: 0.75,
        freq: "weekly",
      });
    }

    for (const a of anime || []) {
      if (!a?.id) continue;
      const route = `/anime/${a.id}`;
      if (seen.has(route)) continue;
      seen.add(route);
      dynamicEntries.push({
        path: route,
        priority: 0.75,
        freq: "weekly",
      });
    }
  } catch {
    // Keep sitemap working cleanly even if backend is offline during static build
  }

  return [...staticRoutes, ...langRoutes, ...genreRoutes, ...dynamicEntries].map((entry) => ({
    url: `${SITE_URL}${entry.path}`,
    lastModified: now,
    changeFrequency: entry.freq,
    priority: entry.priority,
  }));
}
