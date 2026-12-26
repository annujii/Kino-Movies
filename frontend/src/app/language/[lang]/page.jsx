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
