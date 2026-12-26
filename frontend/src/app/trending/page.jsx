import Link from "next/link";
import CatalogGrid from "@/components/CatalogGrid";
import Pagination from "@/components/Pagination";
import { fetchCatalog } from "@/lib/api";

export const metadata = {
  title: "Trending Movies & Hindi Web Series This Week (2026)",
  description:
    "Auto-updated weekly Top 10 chart of trending movies, Hindi web series, Korean dramas, and popular releases on KINOMOVIES.",
  keywords: [
    "trending movies and web series this week",
    "top 10 hindi web series 2026",
    "trending indian ott shows",
  ],
  alternates: { canonical: "/trending" },
};

export default async function TrendingPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const type = ["movie", "tv"].includes(sp.type) ? sp.type : "all";
  const page = Math.max(1, Number(sp.page || 1) || 1);

  const data = await fetchCatalog({
    category: "trending",
    media_type: type,
    page,
  });

  const tabs = [
    { key: "all", label: "All trending" },
    { key: "movie", label: "Movies" },
    { key: "tv", label: "Series" },
  ];

  return (
    <div className="page-shell pt-28 pb-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[var(--line)] pb-6">
        <h1 className="section-heading">Trending this week</h1>
        <div className="flex items-center gap-2">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={t.key === "all" ? "/trending" : `/trending?type=${t.key}`}
              className={`px-4 py-2 rounded-full text-[14px] font-semibold border transition ${
                type === t.key
                  ? "bg-[var(--text)] border-[var(--text)] text-[var(--bg)]"
                  : "border-[var(--line)] text-[var(--text-2)] hover:border-white/40 hover:text-[var(--text)]"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </div>

      <CatalogGrid items={data.items} error={data.error} />

      <Pagination
        basePath="/trending"
        params={type !== "all" ? { type } : {}}
        currentPage={data.page}
        totalPages={data.total_pages}
      />
    </div>
  );
}
