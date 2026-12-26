import CatalogGrid from "@/components/CatalogGrid";
import FilterBar from "@/components/FilterBar";
import Pagination from "@/components/Pagination";
import { fetchCatalog, fetchGenres } from "@/lib/api";
import { capitalize } from "@/lib/constants";
import { buildItemListSchema, safeJsonLd } from "@/lib/schema";

export async function generateMetadata({ params }) {
  const { lang } = await params;
  const slug = (lang || "").toLowerCase();
  const label = capitalize(slug);

  const customMeta = {
    hindi: {
      title: "Latest Hindi Web Series & Bollywood Movies List (2026)",
      description:
        "Discover the latest Hindi web series list 2026, Bollywood blockbusters, and Hindi dubbed releases with complete season & episode guides on KINOMOVIES.",
      keywords: [
        "latest hindi web series list 2026",
        "hindi dubbed movies list 2026",
        "indian ott releases hindi",
        "best hindi crime thriller series",
      ],
    },
    korean: {
      title: "Best Korean Thriller, Horror & Crime Dramas (Hindi Dubbed Guide)",
      description:
        "Explore the best Korean thriller dramas, horror K-dramas, suspense movies, and crime series with season & episode tracking on KINOMOVIES.",
      keywords: [
        "best korean thriller drama in hindi dubbed",
        "best horror korean drama in hindi",
        "best crime korean drama in hindi dubbed",
        "best suspense thriller korean drama",
      ],
    },
    tamil: {
      title: "Tamil & South Indian Movies Catalog (2026) — Hindi Dubbed Guide",
      description:
        "Browse trending Tamil and South Indian movies & series list 2026 with genres, ratings, and watch guides.",
      keywords: ["south indian hindi dubbed movies list 2026", "tamil movies catalog 2026"],
    },
    telugu: {
      title: "Telugu & South Indian Movies Catalog (2026) — Complete Guide",
      description:
        "Explore popular Telugu and South Indian action, thriller, and drama movies with ratings and multi-part collections.",
      keywords: ["south indian hindi dubbed movies 2026", "telugu movies list 2026"],
    },
    south: {
      title: "South Indian Hits — Tamil, Telugu, Malayalam & Kannada (2026)",
      description:
        "Explore top South Indian movies and web series across Tamil, Telugu, Malayalam, and Kannada on KINOMOVIES.",
      keywords: ["south indian movies list 2026", "tamil telugu malayalam kannada hits"],
    },
    regional: {
      title: "Regional Indian Cinema — Bengali, Punjabi, Marathi, Gujarati & Urdu",
      description:
        "Discover top regional movies and web series in Bengali, Punjabi, Marathi, Gujarati, Bhojpuri, and Urdu on KINOMOVIES.",
      keywords: ["bengali punjabi marathi gujarati movies 2026", "regional indian cinema"],
    },
    bengali: {
      title: "Bengali Movies & Web Series List (2026) — Complete Catalog",
      description: "Browse trending Bengali films and web series with ratings and guides on KINOMOVIES.",
      keywords: ["bengali movies list 2026", "bengali web series"],
    },
    punjabi: {
      title: "Punjabi Movies & Comedy Hits List (2026) — Complete Catalog",
      description: "Browse latest Punjabi movies, comedies, and dramas on KINOMOVIES.",
      keywords: ["punjabi movies list 2026", "new punjabi movies"],
    },
    marathi: {
      title: "Marathi Movies & Series List (2026) — Complete Catalog",
      description: "Discover popular Marathi cinema and shows with ratings on KINOMOVIES.",
      keywords: ["marathi movies list 2026", "marathi cinema"],
    },
    gujarati: {
      title: "Gujarati Movies & Series List (2026) — Complete Catalog",
      description: "Discover trending Gujarati movies and series on KINOMOVIES.",
      keywords: ["gujarati movies list 2026", "new gujarati movies"],
    },
    bhojpuri: {
      title: "Bhojpuri Movies List (2026) — Complete Catalog",
      description: "Browse Bhojpuri action, drama, and comedy movies on KINOMOVIES.",
      keywords: ["bhojpuri movies list 2026", "new bhojpuri movie"],
    },
    urdu: {
      title: "Urdu Dramas & Movies List (2026) — Complete Catalog",
      description: "Explore acclaimed Urdu dramas and movies with complete episode tracking on KINOMOVIES.",
      keywords: ["urdu dramas list 2026", "best urdu movies"],
    },
  };

  const entry = customMeta[slug] || {
    title: `${label} Movies & Web Series — Complete Catalog`,
    description: `Browse ${label} movies and web series with filters, episode tracking, and season guides on KINOMOVIES.`,
    keywords: [`${slug} movies list 2026`, `${slug} web series guide`],
  };

  return {
    title: entry.title,
    description: entry.description,
    keywords: entry.keywords,
    alternates: { canonical: `/language/${slug}` },
  };
}

export default async function LanguagePage({ params, searchParams }) {
  const { lang: rawLang } = await params;
  const sp = (await searchParams) || {};
  const lang = (rawLang || "").toLowerCase();
  const label = capitalize(lang);
  const type = sp.type || "all";
  const genre = sp.genre || "";
  const year = sp.year || "";
  const sort_by = sp.sort_by || "";
  const q = (sp.q || "").trim();
  const page = Math.max(1, Number(sp.page || 1) || 1);

  const [data, genres] = await Promise.all([
    fetchCatalog({
      language: lang,
      media_type: type,
      genre: genre || undefined,
      year: year || undefined,
      sort_by: sort_by || undefined,
      q: q || undefined,
      page,
    }),
    fetchGenres(),
  ]);

  const schema = buildItemListSchema(`${label} Movies & Series`, data.items, `/language/${lang}`);

  return (
    <div className="page-shell pt-28 pb-8 space-y-10">
      <div className="space-y-2">
        <h1 className="section-heading">{label} cinema</h1>
        {data.total_results > 0 && (
          <p className="text-[16px] text-[var(--muted)]">
            {data.total_results.toLocaleString()} titles
          </p>
        )}
      </div>

      <FilterBar
        basePath={`/language/${lang}`}
        genres={genres}
        hideLanguage
        initial={{ q, type, language: lang, genre, year, sort_by }}
      />

      <CatalogGrid items={data.items} error={data.error} preferredLang={lang} />

      <Pagination
        basePath={`/language/${lang}`}
        params={{ q, type: type !== "all" ? type : "", genre, year, sort_by }}
        currentPage={data.page}
        totalPages={data.total_pages}
      />

      {schema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
        />
      )}
    </div>
  );
}
