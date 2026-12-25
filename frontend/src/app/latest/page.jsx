import Link from "next/link";
import CatalogGrid from "@/components/CatalogGrid";
import LiveSyncBadge from "@/components/LiveSyncBadge";
import Pagination from "@/components/Pagination";
import { fetchLatest, fetchSyncStatus } from "@/lib/api";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Latest Hindi & English OTT Releases This Week (2026)",
  description:
    "Auto-updated list of latest Hindi web series, Bollywood movies, and English OTT releases synced automatically every 30 minutes.",
  keywords: [
    "latest hindi web series list 2026",
    "indian ott releases this week",
    "new movies released this week india",
    "latest english movies and series",
  ],
  alternates: { canonical: "/latest" },
};

export default async function LatestPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const type = ["movie", "tv"].includes(sp.type) ? sp.type : "all";
  const language = (sp.language || "").toLowerCase();
  const page = Math.max(1, Number(sp.page || 1) || 1);

  const [data, syncStatus] = await Promise.all([
    fetchLatest({ media_type: type, language, page }),
    fetchSyncStatus(),
  ]);

  const tabs = [
    { label: "All latest", href: "/latest", active: type === "all" && !language },
    { label: "Movies", href: "/latest?type=movie", active: type === "movie" && !language },
    { label: "Series", href: "/latest?type=tv", active: type === "tv" && !language },
    { label: "Hindi", href: "/latest?language=hindi", active: language === "hindi" },
    { label: "Tamil", href: "/latest?language=tamil", active: language === "tamil" },
    { label: "Telugu", href: "/latest?language=telugu", active: language === "telugu" },
  ];

  return (
    <div className="page-shell pt-28 pb-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[var(--line)] pb-6">
        <div className="space-y-2">
          <h1 className="section-heading">Latest releases</h1>
          <p className="text-[16px] text-[var(--muted)]">
            Automatically synced movies and series, updated every 30 minutes.
          </p>
        </div>
        <LiveSyncBadge initialStatus={syncStatus} compact />
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className={`shrink-0 px-4 py-2 rounded-full text-[14px] font-semibold border transition ${
              t.active
                ? "bg-[var(--text)] border-[var(--text)] text-[var(--bg)]"
                : "border-[var(--line)] text-[var(--text-2)] hover:border-white/40 hover:text-[var(--text)]"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <CatalogGrid
        items={data.items}
        error={data.error}
        preferredLang={language}
        emptyText="No new releases loaded yet. Click Auto-sync above to refresh."
      />

      <Pagination
        basePath="/latest"
        params={{ type: type !== "all" ? type : "", language }}
        currentPage={data.page}
        totalPages={data.total_pages}
      />
    </div>
  );
}
