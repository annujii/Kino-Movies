"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LANGUAGES, POPULAR_GENRES } from "@/lib/constants";
import CommandSearch from "./CommandSearch";

const NAV_ITEMS = [
  { href: "/", label: "Discover", color: "#FFC46B" },
  { href: "/latest", label: "Latest", color: "#8EF0B8" },
  { href: "/movies", label: "Movies", color: "#FF8A7A" },
  { href: "/series", label: "Series", color: "#B6A6FF" },
  { href: "/anime", label: "Anime", color: "#7AD7FF" },
  { href: "/roulette", label: "Roulette", color: "#F6DA85" },
  { href: "/catalog", label: "Browse", color: "#FF9EC7" },
];

function BrandLogo() {
  return (
    <Link
      href="/"
      prefetch={false}
      className="kino-logo group inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap select-none"
      aria-label="KINOMOVIES Home"
    >
      {/* Premium Cinema Emblem: Animated Border Squircle + Geometric Play-K */}
      <span className="kino-emblem relative w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] p-[1.5px] shrink-0 overflow-hidden">
        <span aria-hidden="true" className="kino-emblem-spin" />
        <span className="relative z-10 w-full h-full rounded-[8.5px] bg-[#090C12] flex items-center justify-center">
          <svg
            className="kino-play-svg w-4 h-4 sm:w-[18px] sm:h-[18px]"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path d="M5 4v16" stroke="#FFC46B" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M10.5 4.8L20.5 12L10.5 19.2V4.8Z" fill="url(#kinoPlayGrad)" />
            <defs>
              <linearGradient id="kinoPlayGrad" x1="10" y1="5" x2="21" y2="19" gradientUnits="userSpaceOnUse">
                <stop stopColor="#FFE29F" />
                <stop offset="0.52" stopColor="#FF5E7E" />
                <stop offset="1" stopColor="#9B7CFF" />
              </linearGradient>
            </defs>
          </svg>
        </span>
      </span>

      {/* Bold Hollywood-Style Kinetic Wordmark */}
      <span className="relative inline-flex flex-col leading-none">
        <span className="inline-flex items-center font-sans font-extrabold text-[19px] sm:text-[22px] leading-none tracking-[-0.03em] kino-word-wrap">
          <span className="kino-text-kino">KINO</span>
          <span className="kino-text-movies">MOVIES</span>
          <span aria-hidden="true" className="kino-live-spark ml-1 w-1.5 h-1.5 rounded-full bg-[#FF4D6D] shrink-0" />
        </span>
        <span aria-hidden="true" className="kino-laser-bar mt-[3px] h-[2px] w-full rounded-full" />
      </span>
    </Link>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [query, setQuery] = useState("");
  const moreRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e) {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    }
    function handleKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setMoreOpen(false);
        setMobileOpen(false);
      }
    }
    function handleCustomOpen() {
      setSearchOpen(true);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("streamhub-open-search", handleCustomOpen);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("streamhub-open-search", handleCustomOpen);
    };
  }, []);

  function submitSearch(e) {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    setSearchOpen(false);
    setMobileOpen(false);
    router.push(`/catalog?q=${encodeURIComponent(cleaned)}`);
  }

  return (
    <>
      {/* 100% solid opaque header — ZERO poster bleed, crisp colorful bottom strip */}
      <header
        className="fixed top-0 inset-x-0 z-[70] h-[72px]"
        style={{ backgroundColor: "#07090D" }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden opacity-85"
          style={{
            background:
              "linear-gradient(90deg, #FFC46B 0%, #FF8A7A 28%, #B6A6FF 55%, #7AD7FF 78%, #8EF0B8 100%)",
          }}
        >
          <div className="accent-sheen h-full w-1/3" />
        </div>

        <div className="page-shell h-full flex items-center justify-between gap-4">
          {/* Left: Instrument Serif Logo */}
          <BrandLogo />

          {/* Center: Colorful Navigation Pills */}
          <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={`px-3.5 py-1.5 rounded-full text-[14px] font-medium transition-colors duration-200 whitespace-nowrap border ${
                    active
                      ? "text-[#07090D] font-semibold"
                      : "border-transparent text-[var(--text-2)] hover:text-[var(--text)] hover:bg-white/[0.08]"
                  }`}
                  style={
                    active
                      ? { backgroundColor: item.color, borderColor: item.color }
                      : undefined
                  }
                >
                  {item.label}
                </Link>
              );
            })}

            {/* Explore Glass Dropdown */}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                aria-expanded={moreOpen}
                aria-haspopup="true"
                className={`px-3.5 py-1.5 rounded-full text-[14px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap border ${
                  pathname.startsWith("/language/") || pathname.startsWith("/genre/") || moreOpen
                    ? "border-white/22 bg-white/12 text-[var(--text)]"
                    : "border-transparent text-[var(--text-2)] hover:text-[var(--text)] hover:bg-white/[0.06]"
                }`}
              >
                Explore
                <svg
                  className={`w-3.5 h-3.5 transition-transform ${moreOpen ? "rotate-180" : ""}`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {moreOpen && (
                <div
                  className="drawer-enter absolute right-0 top-[50px] w-[520px] rounded-2xl border border-white/16 p-5 grid grid-cols-5 gap-4 shadow-2xl"
                  style={{ backgroundColor: "#0B0F17" }}
                >
                  <div className="col-span-2">
                    <div className="text-[12.5px] font-semibold text-[#8EF0B8] mb-3">
                      Languages
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                      {LANGUAGES.slice(0, 8).map((lang) => (
                        <Link
                          key={lang.slug}
                          href={`/language/${lang.slug}`}
                          prefetch={false}
                          className="py-1.5 text-[14.5px] text-[var(--text-2)] hover:text-[#FFC46B] transition-colors"
                        >
                          {lang.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                  <div className="col-span-3">
                    <div className="text-[12.5px] font-semibold text-[#B6A6FF] mb-3">
                      Genres
                    </div>
                    <div className="grid grid-cols-3 gap-x-4 gap-y-1">
                      {POPULAR_GENRES.slice(0, 8).map((genre) => (
                        <Link
                          key={genre.slug}
                          href={`/genre/${genre.slug}`}
                          prefetch={false}
                          className="py-1.5 text-[14.5px] text-[var(--text-2)] hover:text-[#FF8A7A] transition-colors"
                        >
                          {genre.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open instant search"
              className="hidden lg:inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-white/14 bg-white/[0.04] text-[13px] font-medium text-[var(--text-2)] hover:text-[var(--text)] hover:border-white/35 transition whitespace-nowrap shrink-0"
            >
              <svg
                className="w-3.5 h-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <span>Search</span>
              <kbd className="text-[11px] font-normal text-[var(--muted)]">⌘K</kbd>
            </button>

            <Link
              href="/watchlist"
              prefetch={false}
              className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-[13px] font-semibold border transition whitespace-nowrap shrink-0 ${
                pathname === "/watchlist"
                  ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)]"
                  : "border-white/18 bg-white/[0.05] text-[var(--text)] hover:border-white/45"
              }`}
            >
              Watchlist
            </Link>

            {/* Mobile search trigger + menu toggle */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="lg:hidden w-9 h-9 rounded-full border border-white/16 bg-white/[0.05] text-[var(--text)] flex items-center justify-center hover:border-white/35 transition"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-white/16 bg-[var(--bg)] text-[13px] font-medium text-[var(--text)] hover:border-white/35 transition"
            >
              {mobileOpen ? "Close" : "Menu"}
            </button>
          </div>
        </div>

        {/* Solid Dark Colorful Mobile Menu Drawer */}
        {mobileOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden fixed inset-x-0 top-[72px] bottom-0 bg-black/65"
            />
            <div className="lg:hidden relative px-3.5 sm:px-6 pt-3">
              <div
                className="drawer-enter max-w-[1320px] mx-auto rounded-2xl border border-white/16 p-5 space-y-5 max-h-[calc(100vh-96px)] overflow-y-auto shadow-2xl"
                style={{ backgroundColor: "#0B0F17" }}
              >
                <form
                  onSubmit={submitSearch}
                  className="flex items-center gap-2 border-b border-white/15 pb-3"
                >
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search movies, series, or anime..."
                    className="flex-1 bg-transparent text-[15px] text-[var(--text)] placeholder:text-[var(--text-2)]/70 focus:outline-none min-w-0"
                  />
                  <button type="submit" className="btn-primary !py-2 !px-4 !text-[13px]">
                    Go
                  </button>
                </form>

                <div className="grid grid-cols-2 gap-2">
                  {NAV_ITEMS.map((item) => {
                    const active =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={false}
                        className={`px-4 py-2.5 rounded-full text-[14px] font-medium text-center border transition-colors ${
                          active
                            ? "text-[#07090D] font-semibold"
                            : "bg-[#131926] border-white/12 text-[var(--text)] hover:border-white/30"
                        }`}
                        style={
                          active
                            ? { backgroundColor: item.color, borderColor: item.color }
                            : undefined
                        }
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                  <Link
                    href="/watchlist"
                    className={`px-4 py-2.5 rounded-full text-[14px] font-medium text-center border transition-colors ${
                      pathname === "/watchlist"
                        ? "bg-[#FFC46B] text-[#07090D] border-[#FFC46B] font-semibold"
                        : "bg-[#131926] border-white/12 text-[var(--text)] hover:border-white/30"
                    }`}
                  >
                    Watchlist
                  </Link>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-white/14">
                  <div className="text-[13px] font-semibold text-[#8EF0B8]">Languages</div>
                  <div className="flex flex-wrap gap-2">
                    {LANGUAGES.slice(0, 8).map((l) => (
                      <Link
                        key={l.slug}
                        href={`/language/${l.slug}`}
                        className="px-3 py-1 rounded-full text-[13px] bg-[#131926] border border-white/14 text-[var(--text)] hover:border-[#8EF0B8] hover:text-[#8EF0B8] transition-colors"
                      >
                        {l.label}
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-white/14">
                  <div className="text-[13px] font-semibold text-[#B6A6FF]">Genres</div>
                  <div className="flex flex-wrap gap-2">
                    {POPULAR_GENRES.slice(0, 10).map((g) => (
                      <Link
                        key={g.slug}
                        href={`/genre/${g.slug}`}
                        className="px-3 py-1 rounded-full text-[13px] bg-[#131926] border border-white/14 text-[var(--text)] hover:border-[#B6A6FF] hover:text-[#B6A6FF] transition-colors"
                      >
                        {g.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </header>

      {/* Instant Search Command Palette */}
      <CommandSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
