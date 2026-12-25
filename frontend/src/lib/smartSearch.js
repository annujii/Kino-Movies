const GENRE_KEYWORDS = [
  { slug: "action", words: ["action", "fight", "fighting", "superhero", "martial", "war-action", "explosive"] },
  { slug: "thriller", words: ["thriller", "suspense", "mind-bending", "mindbending", "twist", "tense", "psychological"] },
  { slug: "crime", words: ["crime", "mafia", "gangster", "detective", "heist", "police", "murder", "mystery-crime"] },
  { slug: "comedy", words: ["comedy", "funny", "hilarious", "laugh", "romcom", "sitcom"] },
  { slug: "horror", words: ["horror", "scary", "ghost", "haunted", "slasher", "zombie", "spooky"] },
  { slug: "science-fiction", words: ["sci-fi", "scifi", "space", "alien", "cyberpunk", "future", "robot", "time-travel"] },
  { slug: "romance", words: ["romance", "romantic", "love", "couple", "heartwarming"] },
  { slug: "drama", words: ["drama", "emotional", "deep", "biopic", "true-story"] },
  { slug: "animation", words: ["animation", "animated", "anime", "cartoon", "pixar", "disney"] },
  { slug: "mystery", words: ["mystery", "whodunit", "secret", "conspiracy"] },
  { slug: "adventure", words: ["adventure", "quest", "journey", "survival", "treasure"] },
  { slug: "fantasy", words: ["fantasy", "magic", "dragon", "wizard", "mythology"] },
];

const LANG_KEYWORDS = [
  { slug: "hindi", words: ["hindi", "bollywood", "desi", "indian"] },
  { slug: "english", words: ["english", "hollywood"] },
  { slug: "tamil", words: ["tamil", "kollywood"] },
  { slug: "telugu", words: ["telugu", "tollywood"] },
  { slug: "malayalam", words: ["malayalam", "mollywood"] },
  { slug: "kannada", words: ["kannada", "sandalwood"] },
  { slug: "korean", words: ["korean", "kdrama", "k-drama", "korea"] },
  { slug: "japanese", words: ["japanese", "japan", "jdrama"] },
  { slug: "spanish", words: ["spanish", "spain"] },
  { slug: "french", words: ["french", "france"] },
];

export function parseSmartQuery(raw = "") {
  const text = raw.toLowerCase().trim();
  if (!text) return null;

  const tokens = text.split(/\s+/);
  let genre = null;
  let language = null;
  let type = "all";
  let sort_by = null;
  let year = null;
  const labels = [];

  for (const g of GENRE_KEYWORDS) {
    if (g.words.some((w) => text.includes(w))) {
      genre = g.slug;
      labels.push(g.slug.replace("-", " ").replace(/\b\w/g, (c) => c.toUpperCase()));
      break;
    }
  }

  for (const l of LANG_KEYWORDS) {
    if (l.words.some((w) => tokens.includes(w) || text.includes(w))) {
      language = l.slug;
      labels.push(l.slug.charAt(0).toUpperCase() + l.slug.slice(1));
      break;
    }
  }

  if (/\b(series|show|shows|tv|kdrama|k-drama|anime|webseries)\b/.test(text)) {
    type = "tv";
    labels.push("TV Series");
  } else if (/\b(movie|movies|film|films)\b/.test(text)) {
    type = "movie";
    labels.push("Movies");
  }

  if (/\b(best|top|highest|rated|masterpiece|critically)\b/.test(text)) {
    sort_by = "vote_average.desc";
    labels.push("Top Rated");
  } else if (/\b(new|latest|recent|fresh|2026|2025)\b/.test(text)) {
    sort_by = type === "tv" ? "first_air_date.desc" : "primary_release_date.desc";
    labels.push("Latest");
  }

  const yearMatch = text.match(/\b(19\d{2}|20\d{2})\b/);
  if (yearMatch) {
    year = yearMatch[1];
    labels.push(year);
  }

  if (!genre && !language && !sort_by && !year && type === "all") {
    return null;
  }

  const qs = new URLSearchParams();
  if (type !== "all") qs.set("type", type);
  if (language) qs.set("language", language);
  if (genre) qs.set("genre", genre);
  if (year) qs.set("year", year);
  if (sort_by) qs.set("sort_by", sort_by);

  return {
    href: `/catalog?${qs.toString()}`,
    summary: labels.join(" • "),
    params: { type, language, genre, year, sort_by },
  };
}
