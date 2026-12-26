import { SITE_URL } from "./constants";

export function safeJsonLd(schema) {
  return JSON.stringify(schema).replace(/</g, "\\u003c");
}

export function buildWebsiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "KINOMOVIES",
    url: SITE_URL,
    description:
      "Auto-synced Hindi web series, Bollywood, South Indian, Korean drama, and anime watch-order guide with random movie picker and free browser watchlist.",
    inLanguage: ["en-IN", "hi-IN"],
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/catalog?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbSchema(items = []) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: it.name,
      item: it.url.startsWith("http") ? it.url : `${SITE_URL}${it.url}`,
    })),
  };
}

export function buildMediaSchema(data, type) {
  if (!data || !data.title) return null;
  const isMovie = type === "movie";
  const rating = Number(data.rating || 0);
  const voteCount = Number(data.vote_count || 0);

  const schema = {
    "@context": "https://schema.org",
    "@type": isMovie ? "Movie" : "TVSeries",
    name: data.title,
    url: `${SITE_URL}/watch/${type}/${data.id}`,
    description: data.overview || `Watch ${data.title} — seasons, episode guide & cast on KINOMOVIES.`,
    image: data.poster_hd || data.poster_url || undefined,
    datePublished: data.release_date || undefined,
    genre: data.genres && data.genres.length > 0 ? data.genres : undefined,
    inLanguage: data.original_language || undefined,
  };

  if (rating > 0 && voteCount > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: rating,
      bestRating: 10,
      worstRating: 0,
      ratingCount: voteCount,
    };
  }

  if (!isMovie) {
    if (data.number_of_seasons) schema.numberOfSeasons = data.number_of_seasons;
    if (data.number_of_episodes) schema.numberOfEpisodes = data.number_of_episodes;
  }

  return schema;
}

export function buildAnimeSchema(anime) {
  if (!anime || !anime.title) return null;
  const isMovie = anime.format === "MOVIE";
  const rating = Number(anime.rating || 0);
  const schema = {
    "@context": "https://schema.org",
    "@type": isMovie ? "Movie" : "TVSeries",
    name: anime.title,
    alternateName: anime.romaji_title || undefined,
    url: `${SITE_URL}/anime/${anime.id}`,
    description:
      anime.overview ||
      `${anime.title} watch order, complete seasons, movies, and Sub & Dub episode guide on KINOMOVIES.`,
    image: anime.poster_hd || anime.poster_url || undefined,
    genre: anime.genres?.length ? anime.genres : undefined,
    inLanguage: "ja",
  };
  if (!isMovie) {
    if (anime.seasons_chain?.length) schema.numberOfSeasons = anime.seasons_chain.length;
    if (anime.available_episodes) schema.numberOfEpisodes = anime.available_episodes;
  }
  if (rating > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: rating,
      bestRating: 10,
      worstRating: 0,
      ratingCount: Math.max(1, Number(anime.popularity || 1)),
    };
  }
  return schema;
}

export function buildItemListSchema(name, items = [], path = "/") {
  if (!items || items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    url: `${SITE_URL}${path}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((item, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url:
          item.media_type === "anime"
            ? `${SITE_URL}/anime/${item.id}`
            : `${SITE_URL}/watch/${item.media_type}/${item.id}`,
        name: item.title,
      })),
    },
  };
}
