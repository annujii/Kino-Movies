import CatalogGrid from "@/components/CatalogGrid";
import FilterBar from "@/components/FilterBar";
import Pagination from "@/components/Pagination";
import { fetchCatalog, fetchGenres } from "@/lib/api";
import { buildItemListSchema, safeJsonLd } from "@/lib/schema";

function formatGenreLabel(slug = "") {
  return decodeURIComponent(slug)
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function generateMetadata({ params }) {
  const { slug: rawSlug } = await params;
  const slug = (rawSlug || "").toLowerCase();
  const label = formatGenreLabel(slug);
  return {
    title: `Best ${label} Movies & Web Series List (2026)`,
    description: `Discover top-rated ${label} movies, Hindi web series, Korean dramas, and complete season guides on KINOMOVIES.`,
    keywords: [
      `best ${label.toLowerCase()} movies list 2026`,
      `top ${label.toLowerCase()} web series hindi`,
      `${label.toLowerCase()} movies and series guide`,
    ],
    alternates: { canonical: `/genre/${slug}` },
  };
}

export default async function GenrePage({ params, searchParams }) {
  const { slug: rawSlug } = await params;
  const sp = (await searchParams) || {};
  const slug = (rawSlug || "").toLowerCase();
  const label = formatGenreLabel(slug);
  const type = sp.type || "all";
  const language = sp.language || "";
  const year = sp.year || "";
  const sort_by = sp.sort_by || "";
  const q = (sp.q || "").trim();
  const page = Math.max(1, Number(sp.page || 1) || 1);

  const [data, genres] = await Promise.all([
    fetchCatalog({
      genre: slug,
      media_type: type,
      language: language || undefined,
      year: year || undefined,
      sort_by: sort_by || undefined,
      q: q || undefined,
      page,
    }),
    fetchGenres(),
  ]);

  const schema = buildItemListSchema(`${label} Movies & Series`, data.items, `/genre/${slug}`);

  return (
    <div className="page-shell pt-28 pb-8 space-y-10">
      <div className="space-y-2">
        <h1 className="section-heading">{label}</h1>
        {data.total_results > 0 && (
          <p className="text-[16px] text-[var(--muted)]">
            {data.total_results.toLocaleString()} titles
          </p>
        )}
      </div>

      <FilterBar
        basePath={`/genre/${slug}`}
        genres={genres}
        hideGenre
        initial={{ q, type, language, genre: slug, year, sort_by }}
      />

      <CatalogGrid items={data.items} error={data.error} preferredLang={language} />

      <Pagination
        basePath={`/genre/${slug}`}
        params={{ q, type: type !== "all" ? type : "", language, year, sort_by }}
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
