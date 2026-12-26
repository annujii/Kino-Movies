export const SERVER_API_BASE = (
  process.env.INTERNAL_API_BASE ||
  process.env.NEXT_PUBLIC_API_BASE ||
  "http://127.0.0.1:8000"
).replace(/\/$/, "");
// On the browser, use relative "" so Next.js /api/* rewrite works seamlessly on localhost, LAN & tunnels (trycloudflare.com).
export const API_BASE = typeof window === "undefined" ? SERVER_API_BASE : "";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export const LANGUAGES = [
  { slug: "hindi", label: "Hindi", code: "hi" },
  { slug: "english", label: "English", code: "en" },
  { slug: "tamil", label: "Tamil", code: "ta" },
  { slug: "telugu", label: "Telugu", code: "te" },
  { slug: "malayalam", label: "Malayalam", code: "ml" },
  { slug: "kannada", label: "Kannada", code: "kn" },
  { slug: "bengali", label: "Bengali", code: "bn" },
  { slug: "punjabi", label: "Punjabi", code: "pa" },
  { slug: "marathi", label: "Marathi", code: "mr" },
  { slug: "gujarati", label: "Gujarati", code: "gu" },
  { slug: "bhojpuri", label: "Bhojpuri", code: "bho" },
  { slug: "urdu", label: "Urdu", code: "ur" },
  { slug: "korean", label: "Korean", code: "ko" },
  { slug: "japanese", label: "Japanese", code: "ja" },
  { slug: "spanish", label: "Spanish", code: "es" },
  { slug: "french", label: "French", code: "fr" },
];

export const POPULAR_GENRES = [
  { slug: "action", label: "Action" },
  { slug: "thriller", label: "Thriller" },
  { slug: "crime", label: "Crime" },
  { slug: "comedy", label: "Comedy" },
  { slug: "drama", label: "Drama" },
  { slug: "science-fiction", label: "Sci-Fi" },
  { slug: "horror", label: "Horror" },
  { slug: "romance", label: "Romance" },
  { slug: "adventure", label: "Adventure" },
  { slug: "animation", label: "Animation" },
  { slug: "mystery", label: "Mystery" },
  { slug: "fantasy", label: "Fantasy" },
];

export const SORT_OPTIONS_MOVIE = [
  { value: "popularity.desc", label: "Most Popular" },
  { value: "primary_release_date.desc", label: "Latest Releases" },
  { value: "vote_average.desc", label: "Highest Rated" },
  { value: "revenue.desc", label: "Top Box Office" },
];

export const SORT_OPTIONS_TV = [
  { value: "popularity.desc", label: "Most Popular" },
  { value: "first_air_date.desc", label: "Latest Airing" },
  { value: "vote_average.desc", label: "Highest Rated" },
];

export function getRecentYears(count = 26) {
  const current = new Date().getFullYear();
  return Array.from({ length: count }, (_, i) => String(current - i));
}

export function formatRuntime(minutes) {
  if (!minutes || Number.isNaN(Number(minutes))) return null;
  const total = Number(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function capitalize(str = "") {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}
