import Link from "next/link";

export default function EditorialBento({ items = [], syncStatus = null }) {
  const topMovie = items.find((x) => x.media_type === "movie") || items[0] || null;
  const topSeries = items.find((x) => x.media_type === "tv") || items[1] || null;
  const isHealthy = syncStatus?.enabled !== false && syncStatus?.status !== "error";
  const newCount = Number(syncStatus?.new_titles_today || 0);

  return (
    <section
      aria-label="Curated Highlights"
      className="grid grid-cols-1 lg:grid-cols-12 gap-3.5"
    >
      {/* Card 1: Tonight's Double Feature (6 cols) */}
      <div className="lg:col-span-6 rounded-2xl border border-white/[0.1] bg-gradient-to-br from-[#0d1d22] via-[#0e1b21] to-[#0b151a] p-4 sm:p-5 flex flex-col justify-between gap-3.5 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full bg-[#2dd4bf]/18 blur-3xl"
        />
        <div className="relative flex items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[9.5px] font-bold uppercase tracking-[0.2em] text-[#5eead4]">
              Tonight&apos;s Pick
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white mt-0.5 tracking-tight">
              Double <span className="text-gradient-coral">Feature</span>
            </h2>
          </div>
          <Link
            href="/trending"
            className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 hover:text-[#7dd3fc] transition"
          >
            All Charts →
          </Link>
        </div>

        <div className="relative grid grid-cols-2 gap-2.5">
          {[
            { label: "Top Film", item: topMovie },
            { label: "Top Series", item: topSeries },
          ].map(({ label, item }) =>
            item ? (
              <Link
                key={`${item.media_type}-${item.id}`}
                href={`/watch/${item.media_type}/${item.id}`}
                className="group flex items-center gap-3 p-2 rounded-xl border border-white/[0.08] bg-black/35 hover:border-[#2dd4bf]/65 hover:bg-[#2dd4bf]/[0.08] transition"
              >
                <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-[#14262e] shrink-0 border border-white/10">
                  {item.poster_url ? (
                    <img src={item.poster_url} alt={item.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-[#7dd3fc]">
                    {label}
                  </div>
                  <div className="text-xs font-bold text-white truncate group-hover:text-[#5eead4] transition-colors">
                    {item.title}
                  </div>
                  <div className="font-mono text-[9.5px] text-slate-400 mt-0.5">
                    {item.year || ""}{Number(item.rating || 0) > 0 ? ` · ★ ${Number(item.rating).toFixed(1)}` : ""}
                  </div>
                </div>
              </Link>
            ) : null
          )}
        </div>
      </div>

      {/* Card 2: Movie Roulette (3 cols) */}
      <Link
        href="/roulette"
        className="group lg:col-span-3 rounded-2xl border border-[#2dd4bf]/35 bg-gradient-to-br from-[#0c2024] via-[#0b181f] to-[#0b151a] p-4 sm:p-5 flex flex-col justify-between gap-3 hover:border-[#2dd4bf]/80 hover:shadow-[0_14px_40px_rgba(45,212,191,0.2)] transition relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-8 -right-8 w-28 h-28 rounded-full bg-[#38bdf8]/20 blur-2xl"
        />
        <div className="relative flex items-center justify-between">
          <span className="font-mono text-[9.5px] font-bold uppercase tracking-[0.2em] text-[#5eead4]">
            Interactive
          </span>
          <span className="text-xl group-hover:rotate-45 transition-transform duration-300">
            🎲
          </span>
        </div>
        <div className="relative">
          <div className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Movie <span className="text-gradient-coral">Roulette</span>
          </div>
          <p className="text-[11.5px] text-slate-300/80 mt-1">
            Stuck scrolling? Spin a wild card matched to your mood.
          </p>
        </div>
        <span className="relative font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#5eead4] inline-flex items-center gap-1.5 group-hover:translate-x-1 transition-transform">
          Spin Now →
        </span>
      </Link>

      {/* Card 3: Explore Wings + Live Auto-Sync Console (3 cols) */}
      <div className="lg:col-span-3 rounded-2xl border border-white/[0.1] bg-gradient-to-br from-[#0a1b24] via-[#0b161e] to-[#081217] p-4 sm:p-5 flex flex-col justify-between gap-3 overflow-hidden relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-8 -right-8 w-28 h-28 rounded-full bg-[#38bdf8]/16 blur-2xl"
        />
        <div className="relative flex items-center justify-between gap-2 min-w-0">
          <span className="font-mono text-[9.5px] font-bold uppercase tracking-[0.18em] text-[#7dd3fc] whitespace-nowrap">
            Quick Wings
          </span>
          <Link
            href="/latest"
            className="shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#38bdf8]/12 border border-[#38bdf8]/35 font-mono text-[9px] font-bold uppercase tracking-wider text-[#7dd3fc] whitespace-nowrap hover:bg-[#38bdf8]/20 transition"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isHealthy ? "bg-[#38bdf8] animate-pulse" : "bg-[#2dd4bf]"}`} />
            {isHealthy ? (newCount > 0 ? `Auto +${newCount}` : "Auto ON") : "Sync"}
          </Link>
        </div>
        <div className="relative grid grid-cols-2 gap-1.5">
          {[
            { href: "/movies", label: "Movies" },
            { href: "/series", label: "Series" },
            { href: "/anime", label: "Anime" },
            { href: "/language/hindi", label: "Hindi" },
            { href: "/watchlist", label: "Cinema DNA" },
            { href: "/latest", label: "Auto-Added" },
          ].map((wing) => (
            <Link
              key={wing.href}
              href={wing.href}
              className="px-2.5 py-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-200 hover:border-[#38bdf8]/60 hover:text-[#7dd3fc] hover:bg-[#38bdf8]/[0.08] transition text-center truncate"
            >
              {wing.label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
