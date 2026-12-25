import { getHistory, getWatchlist } from "./storage";

const REACTIONS_PREFIX = "streamhub_react_";
const NOTES_PREFIX = "streamhub_note_";

export function getAllReactions() {
  if (typeof window === "undefined") return [];
  const out = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(REACTIONS_PREFIX)) {
        const rest = k.slice(REACTIONS_PREFIX.length);
        const [mediaType, id] = rest.split("_");
        const vibe = window.localStorage.getItem(k);
        if (mediaType && id && vibe) out.push({ mediaType, id, vibe });
      }
    }
  } catch {
    // ignore
  }
  return out;
}

export function getNote(mediaType, id) {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(`${NOTES_PREFIX}${mediaType}_${id}`) || "";
  } catch {
    return "";
  }
}

export function saveNote(mediaType, id, text) {
  if (typeof window === "undefined") return;
  try {
    const key = `${NOTES_PREFIX}${mediaType}_${id}`;
    if (!text || !text.trim()) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, text.trim());
  } catch {
    // ignore
  }
}

export function getTasteProfile() {
  const watchlist = getWatchlist();
  const history = getHistory();
  const reactions = getAllReactions();

  const genreWeights = {};
  const langWeights = {};
  let movieCount = 0;
  let tvCount = 0;

  const add = (item, weight) => {
    if (!item) return;
    if (item.media_type === "tv") tvCount += 1;
    else movieCount += 1;

    const genre = item.primary_genre;
    if (genre && genre !== "Movie" && genre !== "Series") {
      genreWeights[genre] = (genreWeights[genre] || 0) + weight;
    }
    const tags = Array.isArray(item.audio_tags) ? item.audio_tags : [];
    tags.forEach((tag) => {
      if (tag) langWeights[tag] = (langWeights[tag] || 0) + weight;
    });
  };

  watchlist.forEach((w) => add(w, 2));
  history.forEach((h) => add(h, 3));

  const totalSignals = watchlist.length + history.length + reactions.length;
  const topGenres = Object.entries(genreWeights)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxGenreWeight = topGenres[0]?.[1] || 1;

  const topLanguages = Object.entries(langWeights)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  let vibeTitle = "Cinema Explorer";
  const topName = topGenres[0]?.[0] || "";
  if (topName === "Action" || topName === "Adventure") vibeTitle = "Adrenaline Junkie";
  else if (topName === "Thriller" || topName === "Crime" || topName === "Mystery") vibeTitle = "Midnight Sleuth";
  else if (topName === "Science Fiction" || topName === "Fantasy") vibeTitle = "Sci-Fi Visionary";
  else if (topName === "Comedy") vibeTitle = "Feel-Good Binger";
  else if (topName === "Horror") vibeTitle = "Fearless Night Owl";
  else if (topName === "Romance" || topName === "Drama") vibeTitle = "Story Connoisseur";
  else if (topName === "Animation") vibeTitle = "Animated Worldbuilder";

  return {
    totalSignals,
    watchlistCount: watchlist.length,
    historyCount: history.length,
    reactionCount: reactions.length,
    movieCount,
    tvCount,
    vibeTitle,
    topGenres: topGenres.map(([name, score]) => ({
      name,
      score,
      pct: Math.round((score / maxGenreWeight) * 100),
    })),
    topLanguages: topLanguages.map(([name, score]) => ({ name, score })),
    genreWeights,
    langWeights,
  };
}

export function computeMatchScore(item, profile = null) {
  if (!item) return null;
  const p = profile || getTasteProfile();
  if (p.totalSignals < 2 || p.topGenres.length === 0) return null;

  const rating = Number(item.rating || 0);
  let score = 68 + Math.min(12, Math.max(0, (rating - 5) * 3));

  const itemGenres = Array.isArray(item.genres) && item.genres.length > 0
    ? item.genres
    : item.primary_genre
    ? [item.primary_genre]
    : [];

  let genreBoost = 0;
  itemGenres.forEach((g) => {
    const w = p.genreWeights[g] || 0;
    if (w > 0) genreBoost += Math.min(12, w * 2.5);
  });
  score += Math.min(16, genreBoost);

  if (item.language_name && p.langWeights[item.language_name]) {
    score += 5;
  }

  return Math.min(99, Math.max(70, Math.round(score)));
}
