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

  const buildHref = (nextType, nextLang) => {
    const qs = new URLSearchParams();
    if (nextType && nextType !== "all") qs.set("type", nextType);
    if (nextLang) qs.set("language", nextLang);
    const s = qs.toString();
    return s ? `/latest?${s}` : "/latest";
  };

  const typeTabs = [
    { label: "All latest", href: buildHref("all", language), active: type === "all" },
    { label: "Movies", href: buildHref("movie", language), active: type === "movie" },
    { label: "Series", href: buildHref("tv", language), active: type === "tv" },
  ];

  const langTabs = [
    { label: "All languages", href: buildHref(type, ""), active: !language },
    { label: "Hindi", href: buildHref(type, "hindi"), active: language === "hindi" },
    { label: "Tamil", href: buildHref(type, "tamil"), active: language === "tamil" },
    { label: "Telugu", href: buildHref(type, "telugu"), active: language === "telugu" },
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

      <div className="space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {typeTabs.map((t) => (
            <Link
              key={t.label}
              href={t.href}
              prefetch={false}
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
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {langTabs.map((t) => (
            <Link
              key={t.label}
              href={t.href}
              prefetch={false}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-[13px] font-medium border transition ${
                t.active
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-[var(--line)] text-[var(--muted)] hover:border-white/35 hover:text-[var(--text)]"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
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
