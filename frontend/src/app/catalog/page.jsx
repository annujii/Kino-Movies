import CatalogGrid from "@/components/CatalogGrid";
import FilterBar from "@/components/FilterBar";
import Pagination from "@/components/Pagination";
import { fetchCatalog, fetchGenres } from "@/lib/api";
import { buildItemListSchema, safeJsonLd } from "@/lib/schema";

export const metadata = {
  title: "Browse Movies, Series & Shows by Mood, Language & Year",
  description:
    "Filter Bollywood, South Indian Hindi dubbed movies, Korean thrillers, and web series by genre, language, year, and rating with zero login.",
  keywords: [
    "filter movies by mood language year",
    "indian movie and series database",
    "top rated hindi web series and movies",
  ],
  alternates: { canonical: "/catalog" },
};

export default async function CatalogPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = (sp.q || "").trim();
  const type = sp.type || "all";
  const language = sp.language || "";
  const genre = sp.genre || "";
  const year = sp.year || "";
  const sort_by = sp.sort_by || "";
  const category = sp.category || (q ? "" : "trending");
  const page = Math.max(1, Number(sp.page || 1) || 1);

  const [data, genres] = await Promise.all([
    fetchCatalog({
      q: q || undefined,
      media_type: type,
      language: language || undefined,
      genre: genre || undefined,
      year: year || undefined,
      sort_by: sort_by || undefined,
      category: category || undefined,
      page,
    }),
    fetchGenres(),
  ]);

  const titleParts = [];
  if (q) titleParts.push(`“${q}”`);
  else {
    if (category === "top_rated") titleParts.push("Top rated");
    if (language) titleParts.push(language.charAt(0).toUpperCase() + language.slice(1));
    if (genre) titleParts.push(genre.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));
    titleParts.push(type === "tv" ? "Series" : type === "movie" ? "Movies" : "Browse");
    if (year) titleParts.push(`(${year})`);
  }
  const heading = titleParts.join(" ");

  const schema = buildItemListSchema(heading, data.items, "/catalog");

  return (
    <div className="page-shell pt-28 pb-8 space-y-10">
      <div className="space-y-2">
        <h1 className="section-heading">{q ? `Search: ${heading}` : heading}</h1>
        {data.total_results > 0 && (
          <p className="text-[16px] text-[var(--muted)]">
            {data.total_results.toLocaleString()} titles
          </p>
        )}
      </div>

      <FilterBar
        basePath="/catalog"
        genres={genres}
        initial={{ q, type, language, genre, year, sort_by, category }}
      />

      <CatalogGrid items={data.items} error={data.error} preferredLang={language} />

      <Pagination
        basePath="/catalog"
        params={{ q, type: type !== "all" ? type : "", language, genre, year, sort_by, category }}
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
