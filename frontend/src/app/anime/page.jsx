import Link from "next/link";
import AnimeCard from "@/components/AnimeCard";
import Pagination from "@/components/Pagination";
import { API_BASE } from "@/lib/constants";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Anime Watch Order Guide — Complete Seasons, Movies & Sub/Dub Tracker",
  description:
    "Explore trending and top-rated anime with chronological watch order, complete seasons, OVAs, canon movies, airing schedules, and Sub & Dub episode tracking.",
  keywords: [
    "anime watch order guide all seasons and movies",
    "anime sub and dub episode tracker",
    "chronological anime watch order movies OVAs",
    "naruto jujutsu kaisen attack on titan watch order",
  ],
  alternates: { canonical: "/anime" },
};

const TABS = [
  { key: "trending", label: "Trending" },
  { key: "airing", label: "Airing now" },
  { key: "top_rated", label: "Top rated" },
  { key: "popular", label: "Popular" },
  { key: "movies", label: "Movies" },
  { key: "upcoming", label: "Upcoming" },
];

const GENRES = [
  "Action",
  "Adventure",
  "Fantasy",
  "Comedy",
  "Drama",
  "Romance",
  "Sci-Fi",
  "Horror",
  "Mystery",
  "Psychological",
  "Sports",
  "Supernatural",
  "Thriller",
];

async function fetchAnimeCatalog(params) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      qs.set(k, String(v).trim());
    }
  });
  try {
    const res = await fetch(`${API_BASE}/api/anime/catalog?${qs.toString()}`, {
      next: { revalidate: 120 },
    });
    if (!res.ok) {
      return {
        items: [],
        page: 1,
        total_pages: 1,
        total_results: 0,
        error: `Service returned ${res.status}`,
      };
    }
    return await res.json();
  } catch {
    return {
      items: [],
      page: 1,
      total_pages: 1,
      total_results: 0,
      error: "Could not reach the anime catalog right now.",
    };
  }
}

export default async function AnimeHubPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const category = sp.category || "trending";
  const genre = sp.genre || "";
  const q = (sp.q || "").trim();
  const page = Math.max(1, Number(sp.page || 1) || 1);

  const data = await fetchAnimeCatalog({ category, genre, q, page });
  const hero = !q && page === 1 && data.items?.length > 0 ? data.items[0] : null;

  return (
    <div className="space-y-12 pb-16">
      {/* Framed Anime Hero Card cleanly below the navbar patti */}
      {hero && (
        <div className="page-shell pt-[92px]">
          <section className="relative w-full h-[460px] sm:h-[490px] rounded-[22px] border border-[var(--line)] flex items-end overflow-hidden bg-[#0c0f15]">
            {hero.banner_url && (
              <img
                src={hero.banner_url}
                alt={hero.title}
                className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(90deg, rgba(7,9,13,0.95) 0%, rgba(7,9,13,0.72) 48%, rgba(7,9,13,0.22) 100%)",
              }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(7,9,13,0.22) 0%, rgba(7,9,13,0) 35%, rgba(7,9,13,0.92) 100%)",
              }}
            />

            <div className="relative z-10 p-6 sm:p-10 lg:p-12 max-w-2xl space-y-4">
              <p className="text-[13.5px] text-[var(--muted)]">
                Anime wing · Sub &amp; Dub
              </p>
              <h1 className="font-editorial font-normal text-[44px] sm:text-[62px] leading-[0.98] text-[var(--text)] line-clamp-2">
                {hero.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[15px] text-[var(--text-2)]">
                {hero.rating > 0 && (
                  <span className="font-semibold text-[var(--accent)]">
                    ★ {hero.rating.toFixed(1)}
                  </span>
                )}
                {hero.year && <span>{hero.year}</span>}
                <span>{hero.format || "TV"}</span>
                {hero.is_airing && (
                  <span className="text-[var(--text)]">Airing now</span>
                )}
              </div>
              {hero.overview && (
                <p className="text-[15.5px] leading-[1.65] text-[var(--text-2)] line-clamp-2 max-w-xl">
                  {hero.overview}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={`/anime/${hero.id}?ep=1&audio=sub`}
                  className="btn-primary"
                >
                  Watch Sub
                </Link>
                <Link
                  href={`/anime/${hero.id}?ep=1&audio=dub`}
                  className="btn-secondary"
                >
                  Watch Dub
                </Link>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Catalog Controls & Grid */}
      <div className={`page-shell space-y-10 ${hero ? "" : "pt-28"}`}>
        <div className="space-y-6 hairline-b pb-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-1">
              <h2 className="section-heading">
                {q
                  ? `Results for "${q}"`
                  : genre
                  ? `${genre} anime`
                  : "Explore anime"}
              </h2>
              {data.total_results > 0 && (
                <p className="text-[14px] text-[var(--muted)]">
                  {data.total_results.toLocaleString()} titles available
                </p>
              )}
            </div>

            <form action="/anime" method="get" className="flex items-center gap-2.5 lg:w-96">
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search Naruto, One Piece, JJK..."
                aria-label="Search anime"
                className="flex-1 h-11 px-4 rounded-full bg-transparent border border-[var(--line)] text-[14px] text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--accent)] transition-colors"
              />
              <button type="submit" className="btn-primary h-11 py-0 px-5 shrink-0">
                Search
              </button>
            </form>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar pb-1">
            {TABS.map((t) => {
              const active = !q && !genre && category === t.key;
              return (
                <Link
                  key={t.key}
                  href={`/anime?category=${t.key}`}
                  prefetch={false}
                  className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-full text-[14px] font-medium border transition-colors ${
                    active
                      ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold"
                      : "bg-transparent border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text)] hover:text-[var(--text)]"
                  }`}
                >
                  {t.label}
                </Link>
              );
            })}
          </div>

          {/* Genre Pills */}
          <div className="flex items-center gap-2 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar pb-1">
            <Link
              href={`/anime?category=${category}`}
              prefetch={false}
              className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-[13px] border transition-colors ${
                !genre
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--text-2)]"
              }`}
            >
              All genres
            </Link>
            {GENRES.map((g) => (
              <Link
                key={g}
                href={`/anime?genre=${encodeURIComponent(g)}`}
                prefetch={false}
                className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-[13px] border transition-colors ${
                  genre === g
                    ? "border-[var(--accent)] text-[var(--accent)]"
                    : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--text-2)]"
                }`}
              >
                {g}
              </Link>
            ))}
          </div>
        </div>

        {/* Grid / Empty / Error */}
        {data.error ? (
          <div className="hairline-t hairline-b py-14 text-center space-y-3">
            <p className="text-[16px] text-[var(--text)]">{data.error}</p>
            <Link href="/anime" className="btn-secondary inline-flex">
              Try again
            </Link>
          </div>
        ) : data.items?.length === 0 ? (
          <div className="hairline-t hairline-b py-16 text-center space-y-3">
            <p className="card-title">No matching anime found</p>
            <p className="text-[15px] text-[var(--muted)]">
              Try another keyword or clear your genre filter.
            </p>
            <div className="pt-2">
              <Link href="/anime" className="btn-secondary inline-flex">
                Reset filters
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-x-4 sm:gap-y-7 animate-fade-in">
            {data.items.map((item) => (
              <AnimeCard key={item.id} item={item} />
            ))}
          </div>
        )}

        <Pagination
          basePath="/anime"
          params={{ category, genre, q }}
          currentPage={data.page}
          totalPages={data.total_pages}
        />
      </div>
    </div>
  );
}
