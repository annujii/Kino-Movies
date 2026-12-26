import Link from "next/link";
import { LANGUAGES, POPULAR_GENRES } from "@/lib/constants";
import ScrollToTop from "./ScrollToTop";

const PLATFORM_HIGHLIGHTS = [
  {
    title: "Auto-synced catalog",
    desc: "New movies, series, and anime refresh automatically every 15 minutes across trending feeds.",
  },
  {
    title: "Live server probing",
    desc: "Working embeds are automatically sorted to the top with live latency checks before you hit play.",
  },
  {
    title: "Complete seasons & parts",
    desc: "Every TV series, movie collection, and anime franchise links seasons, specials, and episodes cleanly.",
  },
  {
    title: "Private local library",
    desc: "Your watchlist, watch history, notes, and watched episodes stay inside your browser with zero signup.",
  },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 border-t border-[var(--line)] bg-[var(--bg)]">
      {/* Honest platform highlights (no fake reviews) */}
      <div className="page-shell py-14 border-b border-[var(--line)] space-y-8">
        <div className="space-y-1">
          <h3 className="section-heading">Built for effortless discovery</h3>
          <p className="text-[15px] text-[var(--muted)]">
            A calm, fast streaming guide designed around clarity and zero clutter.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {PLATFORM_HIGHLIGHTS.map((item) => (
            <div key={item.title} className="space-y-2 pt-4 border-t border-[var(--line)]">
              <h4 className="font-editorial text-[24px] leading-tight text-[var(--text)]">
                {item.title}
              </h4>
              <p className="text-[14px] leading-[1.65] text-[var(--muted)]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Organized Multi-Column Directory */}
      <div className="page-shell py-14 space-y-12">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-x-8 gap-y-10">
          <div className="col-span-2 md:col-span-4 space-y-4 pr-0 md:pr-6">
            <Link
              href="/"
              prefetch={false}
              className="kino-logo group inline-flex items-center gap-2.5 select-none"
              aria-label="KINOMOVIES Home"
            >
              <span className="kino-emblem relative w-9 h-9 rounded-[10px] p-[1.5px] shrink-0 overflow-hidden">
                <span aria-hidden="true" className="kino-emblem-spin" />
                <span className="relative z-10 w-full h-full rounded-[8.5px] bg-[#090C12] flex items-center justify-center">
                  <svg className="kino-play-svg w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M5 4v16" stroke="#FFC46B" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M10.5 4.8L20.5 12L10.5 19.2V4.8Z" fill="#FF5E7E" />
                  </svg>
                </span>
              </span>
              <span className="relative inline-flex flex-col leading-none">
                <span className="inline-flex items-center font-sans font-extrabold text-[23px] leading-none tracking-[-0.03em] kino-word-wrap">
                  <span className="kino-text-kino">KINO</span>
                  <span className="kino-text-movies">MOVIES</span>
                  <span aria-hidden="true" className="kino-live-spark ml-1 w-1.5 h-1.5 rounded-full bg-[#FF4D6D] shrink-0" />
                </span>
                <span aria-hidden="true" className="kino-laser-bar mt-[3px] h-[2px] w-full rounded-full" />
              </span>
            </Link>
            <p className="text-[14.5px] leading-[1.7] text-[var(--muted)] max-w-sm">
              Discover movies, web series, and anime by mood, language, and genre — with live
              health-probed servers and zero auto-play. KINOMOVIES does not host video files.
            </p>
          </div>

          <div className="col-span-1 md:col-span-2 space-y-3.5">
            <h4 className="text-[14px] font-semibold text-[var(--text)]">Navigate</h4>
            <ul className="space-y-2.5 text-[14px] text-[var(--muted)]">
              <li><Link href="/" prefetch={false} className="hover:text-[var(--text)] transition">Discover</Link></li>
              <li><Link href="/latest" prefetch={false} className="hover:text-[var(--text)] transition">Latest</Link></li>
              <li><Link href="/trending" prefetch={false} className="hover:text-[var(--text)] transition">Top charts</Link></li>
              <li><Link href="/movies" prefetch={false} className="hover:text-[var(--text)] transition">Movies</Link></li>
              <li><Link href="/series" prefetch={false} className="hover:text-[var(--text)] transition">Series</Link></li>
              <li><Link href="/anime" prefetch={false} className="hover:text-[var(--text)] transition">Anime</Link></li>
            </ul>
          </div>

          <div className="col-span-1 md:col-span-2 space-y-3.5">
            <h4 className="text-[14px] font-semibold text-[var(--text)]">Tools</h4>
            <ul className="space-y-2.5 text-[14px] text-[var(--muted)]">
              <li><Link href="/catalog" prefetch={false} className="hover:text-[var(--text)] transition">Browse all</Link></li>
              <li><Link href="/roulette" prefetch={false} className="hover:text-[var(--text)] transition">Roulette</Link></li>
              <li><Link href="/watchlist" prefetch={false} className="hover:text-[var(--text)] transition">Watchlist</Link></li>
              <li><Link href="/catalog?category=top_rated" prefetch={false} className="hover:text-[var(--text)] transition">Top rated</Link></li>
            </ul>
          </div>

          <div className="col-span-1 md:col-span-2 space-y-3.5">
            <h4 className="text-[14px] font-semibold text-[var(--text)]">Languages</h4>
            <ul className="space-y-2.5 text-[14px] text-[var(--muted)]">
              {LANGUAGES.slice(0, 6).map((l) => (
                <li key={l.slug}>
                  <Link href={`/language/${l.slug}`} prefetch={false} className="hover:text-[var(--text)] transition">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-1 md:col-span-2 space-y-3.5">
            <h4 className="text-[14px] font-semibold text-[var(--text)]">Genres</h4>
            <ul className="space-y-2.5 text-[14px] text-[var(--muted)]">
              {POPULAR_GENRES.slice(0, 6).map((g) => (
                <li key={g.slug}>
                  <Link href={`/genre/${g.slug}`} prefetch={false} className="hover:text-[var(--text)] transition">
                    {g.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-[var(--line)] flex flex-col sm:flex-row items-center justify-between gap-4 text-[13.5px] text-[var(--muted)]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <p>© {year} KINOMOVIES. All rights reserved.</p>
            <Link href="/privacy" prefetch={false} className="hover:text-[var(--text)] transition-colors">
              Privacy &amp; Cookies
            </Link>
          </div>
          <ScrollToTop />
        </div>
      </div>
    </footer>
  );
}
