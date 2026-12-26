import Link from "next/link";
import CatalogGrid from "@/components/CatalogGrid";
import FilterBar from "@/components/FilterBar";
import Pagination from "@/components/Pagination";
import { fetchCatalog, fetchGenres } from "@/lib/api";

export const metadata = {
  title: "Movies Catalog — Bollywood, South Indian Hindi Dubbed & Hollywood",
  description:
    "Browse Bollywood, South Indian Hindi dubbed movies 2026, and Hollywood releases by genre, language, rating, and year on KINOMOVIES.",
  keywords: [
    "south indian hindi dubbed movies list 2026",
    "bollywood movies catalog 2026",
    "movies by mood genre language",
    "hindi dubbed movies list",
  ],
  alternates: { canonical: "/movies" },
};

const TABS = [
  { key: "trending", label: "Trending" },
  { key: "popular", label: "Popular" },
  { key: "now_playing", label: "Now playing" },
  { key: "top_rated", label: "Top rated" },
  { key: "upcoming", label: "Upcoming" },
];

export default async function MoviesPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const category = sp.category || "trending";
  const q = (sp.q || "").trim();
  const language = sp.language || "";
  const genre = sp.genre || "";
  const year = sp.year || "";
  const sort_by = sp.sort_by || "";
  const page = Math.max(1, Number(sp.page || 1) || 1);

  const [data, genres] = await Promise.all([
    fetchCatalog({
      category,
      media_type: "movie",
      q: q || undefined,
      language: language || undefined,
      genre: genre || undefined,
      year: year || undefined,
      sort_by: sort_by || undefined,
      page,
    }),
    fetchGenres(),
  ]);

  return (
    <div className="page-shell pt-28 pb-8 space-y-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2">
          <h1 className="section-heading">Movies</h1>
          {data.total_results > 0 && (
            <p className="text-[16px] text-[var(--muted)]">
              {data.total_results.toLocaleString()} films to explore
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {TABS.map((t) => {
            const active = category === t.key && !language && !genre && !year && !sort_by && !q;
            return (
              <Link
                key={t.key}
                href={`/movies?category=${t.key}`}
                className={`shrink-0 px-4 py-2 rounded-full text-[14px] font-semibold border transition ${
                  active
                    ? "bg-[var(--text)] border-[var(--text)] text-[var(--bg)]"
                    : "border-[var(--line)] text-[var(--text-2)] hover:border-white/40 hover:text-[var(--text)]"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </div>
      </div>

      <FilterBar
        basePath="/movies"
        genres={genres}
        showTypeToggle={false}
        initial={{ q, type: "movie", language, genre, year, sort_by, category }}
      />

      <CatalogGrid items={data.items} error={data.error} preferredLang={language} />

      <Pagination
        basePath="/movies"
        params={{ category, q, language, genre, year, sort_by }}
        currentPage={data.page}
        totalPages={data.total_pages}
      />
    </div>
  );
}
