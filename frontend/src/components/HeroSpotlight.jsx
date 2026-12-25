"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { isInWatchlist, toggleWatchlist } from "@/lib/storage";
import { SPOTLIGHT_ACCENTS, useUi } from "./UiProvider";

const AUTOPLAY_MS = 5500;

export default function HeroSpotlight({ items = [] }) {
  const slides = items.filter((x) => x.backdrop_hd || x.backdrop_url).slice(0, 5);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [savedMap, setSavedMap] = useState({});
  const [reducedMotion, setReducedMotion] = useState(false);
  const reduceMotionRef = useRef(false);
  const parallaxRef = useRef(null);
  const parallaxRafRef = useRef(0);
  const { notify, setAccent } = useUi();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduceMotionRef.current = mq.matches;
    setReducedMotion(mq.matches);
    const onChange = (e) => {
      reduceMotionRef.current = e.matches;
      setReducedMotion(e.matches);
      if (e.matches && parallaxRef.current) {
        parallaxRef.current.style.transform = "translate3d(0, 0, 0)";
      }
    };
    mq.addEventListener?.("change", onChange);
    return () => {
      mq.removeEventListener?.("change", onChange);
      if (parallaxRafRef.current) cancelAnimationFrame(parallaxRafRef.current);
    };
  }, []);

  // Auto-scroll through Top 5 every 5.5s (pauses on hover/focus or reduced motion)
  useEffect(() => {
    if (slides.length <= 1 || paused || reducedMotion) return;
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % slides.length);
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [slides.length, paused, reducedMotion]);

  // Smoothly update global CSS --accent (0.6s) on slide change
  useEffect(() => {
    const color = SPOTLIGHT_ACCENTS[idx % SPOTLIGHT_ACCENTS.length];
    setAccent(color);
  }, [idx, setAccent]);

  useEffect(() => {
    function sync() {
      const next = {};
      slides.forEach((s) => {
        next[`${s.media_type}:${s.id}`] = isInWatchlist(s.media_type, s.id);
      });
      setSavedMap(next);
    }
    sync();
    window.addEventListener("streamhub-storage", sync);
    return () => window.removeEventListener("streamhub-storage", sync);
  }, [slides.length]);

  if (slides.length === 0) return null;
  const active = slides[idx] || slides[0];
  const key = `${active.media_type}:${active.id}`;
  const isSaved = Boolean(savedMap[key]);
  const href = `/watch/${active.media_type}/${active.id}`;

  const langs =
    Array.isArray(active.available_languages) && active.available_languages.length > 0
      ? active.available_languages.slice(0, 3)
      : active.language_name
      ? [active.language_name]
      : [];

  function handleMouseMove(e) {
    if (reduceMotionRef.current || !parallaxRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const tx = nx * -8;
    const ty = ny * -6;
    if (parallaxRafRef.current) cancelAnimationFrame(parallaxRafRef.current);
    parallaxRafRef.current = requestAnimationFrame(() => {
      if (parallaxRef.current) {
        parallaxRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      }
    });
  }

  function handleMouseLeave() {
    if (parallaxRafRef.current) cancelAnimationFrame(parallaxRafRef.current);
    if (parallaxRef.current) {
      parallaxRef.current.style.transform = "translate3d(0, 0, 0)";
    }
    setPaused(false);
  }

  function handleBookmark() {
    const next = toggleWatchlist(active);
    setSavedMap((prev) => ({ ...prev, [key]: next }));
    notify(
      next ? `Added "${active.title}" to Watchlist` : `Removed "${active.title}" from Watchlist`,
      next ? "success" : "info"
    );
  }

  function goToSlide(targetIdx) {
    setIdx((targetIdx + slides.length) % slides.length);
  }

  return (
    <section className="page-shell pt-[92px] relative">
      {/* Ultra-soft radial accent wash (zero expensive GPU blur filter!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute inset-x-0 top-[76px] h-[540px] transition-opacity duration-700"
        style={{
          background:
            "radial-gradient(65% 55% at 50% 45%, color-mix(in srgb, var(--accent) 13%, transparent), transparent 72%)",
        }}
      />

      {/* Fixed-height framed Hero card cleanly below the navbar patti — zero poster bleed, zero height jump */}
      <div
        aria-label="Featured titles carousel"
        aria-roledescription="carousel"
        onMouseEnter={() => setPaused(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
        className="relative w-full h-[500px] sm:h-[480px] lg:h-[510px] rounded-[22px] border border-[var(--line)] overflow-hidden bg-[#0c0f15]"
      >
        {/* Crossfading backdrop stack — direct DOM ref parallax (0 React re-renders on mousemove!) */}
        <div
          ref={parallaxRef}
          className="absolute -inset-3 will-change-transform transition-transform duration-300 ease-out"
          style={{ transform: "translate3d(0, 0, 0)" }}
        >
          {slides.map((s, i) => {
            const isCurrent = i === idx;
            const img = s.backdrop_hd || s.backdrop_url;
            return (
              <img
                key={`${s.media_type}-${s.id}`}
                src={img}
                alt={s.title}
                aria-hidden={!isCurrent}
                loading={i === 0 || isCurrent ? "eager" : "lazy"}
                decoding="async"
                fetchPriority={i === 0 ? "high" : "low"}
                style={{
                  transitionProperty: "opacity, transform",
                  transitionDuration: isCurrent ? "600ms, 6500ms" : "600ms, 600ms",
                  transitionTimingFunction: "ease-out, ease-out",
                  transform: isCurrent && !reducedMotion ? "scale(1.05)" : "scale(1)",
                }}
                className={`absolute inset-0 w-full h-full object-cover object-center ${
                  isCurrent ? "opacity-100" : "opacity-0"
                }`}
              />
            );
          })}
        </div>

        {/* Clean dark gradients keeping left text and right 5-item rail ultra-legible */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#07090D]/95 via-[#07090D]/68 to-[#07090D]/42"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#07090D]/90 via-transparent to-[#07090D]/28"
        />

        {/* Framed Inner Layout: Left Feature Copy + Right Vertical 5-Slide Rail */}
        <div className="relative z-10 h-full p-6 sm:p-9 lg:p-11 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left Content */}
          <div className="flex-1 min-w-0 flex flex-col justify-between h-full lg:justify-center gap-6">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-white/14 bg-[#07090D]/55 backdrop-blur-md text-[13px] text-[var(--text-2)] animate-rise stagger-1">
                <span
                  className="w-2 h-2 rounded-full accent-transition shrink-0 dot-pulse"
                  style={{ backgroundColor: "var(--accent)" }}
                />
                <span>
                  Spotlight · {String(idx + 1).padStart(2, "0")} of{" "}
                  {String(slides.length).padStart(2, "0")}
                </span>
              </div>

              <span className="hidden sm:inline-flex px-3.5 py-1 rounded-full border border-white/14 bg-[#07090D]/45 text-[13px] text-[var(--muted)]">
                {active.media_type === "tv" ? "Web series" : "Feature film"}
              </span>
            </div>

            <div key={active.id} className="max-w-2xl space-y-4">
              <h1 className="animate-rise stagger-2 font-editorial font-normal text-[44px] sm:text-[60px] lg:text-[72px] leading-[0.98] text-[var(--text)] line-clamp-2">
                {active.title}
              </h1>

              <div className="animate-rise stagger-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14.5px] text-[var(--text-2)]">
                {Number(active.rating || 0) > 0 && (
                  <span
                    className="font-semibold accent-transition"
                    style={{ color: "var(--accent)" }}
                  >
                    ★ {Number(active.rating).toFixed(1)}
                  </span>
                )}
                {active.year && <span>{active.year}</span>}
                {active.primary_genre && <span>{active.primary_genre}</span>}
                {langs.length > 0 && (
                  <span className="text-[var(--muted)]">{langs.join(" · ")}</span>
                )}
              </div>

              <p className="animate-rise stagger-4 text-[15px] sm:text-[16px] leading-[1.65] text-[var(--text-2)] max-w-xl line-clamp-2">
                {active.overview ||
                  "Open this title for synopsis, cast, seasons, and live health-probed servers."}
              </p>

              <div className="animate-rise stagger-5 flex flex-wrap items-center gap-3 pt-2">
                <Link href={href} className="btn-primary">
                  Watch now
                </Link>
                <button type="button" onClick={handleBookmark} className="btn-secondary">
                  {isSaved ? "✓ In Watchlist" : "+ Watchlist"}
                </button>
              </div>
            </div>

            {/* Mobile/Tablet compact slide progress bar controls */}
            {slides.length > 1 && (
              <div className="flex lg:hidden items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2 flex-1 max-w-xs" role="tablist" aria-label="Choose featured title">
                  {slides.map((s, i) => {
                    const isCurrent = i === idx;
                    return (
                      <button
                        key={`mbar-${s.media_type}-${s.id}`}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        aria-label={`Slide ${i + 1}: ${s.title}`}
                        onClick={() => goToSlide(i)}
                        className="flex-1 py-2"
                      >
                        <span className="block h-[2px] w-full rounded-full bg-white/22 overflow-hidden">
                          {isCurrent && (
                            <span
                              key={`mfill-${idx}-${paused ? "p" : "r"}`}
                              className={`block h-full w-full ${
                                !paused && !reducedMotion ? "hero-progress-fill" : ""
                              }`}
                              style={{ backgroundColor: "var(--accent)" }}
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => goToSlide(idx - 1)}
                    aria-label="Previous slide"
                    className="w-8 h-8 rounded-full border border-white/20 bg-[#07090D]/60 text-[var(--text)] flex items-center justify-center"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => goToSlide(idx + 1)}
                    aria-label="Next slide"
                    className="w-8 h-8 rounded-full border border-white/20 bg-[#07090D]/60 text-[var(--text)] flex items-center justify-center"
                  >
                    ›
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Vertical 5-Item Thumbnail Switcher Rail (Screenshot 2 feature, pure editorial styling) */}
          {slides.length > 1 && (
            <div
              role="tablist"
              aria-label="Top 5 spotlight switcher"
              className="hidden lg:flex flex-col justify-center gap-2.5 w-[276px] xl:w-[300px] shrink-0"
            >
              {slides.map((s, i) => {
                const isCurrent = i === idx;
                const thumb = s.backdrop_url || s.poster_url || s.backdrop_hd;
                return (
                  <button
                    key={`rail-${s.media_type}-${s.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    onClick={() => goToSlide(i)}
                    className={`group relative w-full h-[64px] rounded-[12px] px-2.5 py-2 flex items-center gap-3 text-left border overflow-hidden transition-colors duration-200 hover:translate-x-[2px] ${
                      isCurrent
                        ? "bg-[#07090D]/80 border-[var(--accent)]"
                        : "bg-[#07090D]/50 border-white/10 hover:border-white/30 hover:bg-[#07090D]/68"
                    }`}
                  >
                    <div className="w-[74px] h-[44px] rounded-[7px] overflow-hidden bg-[#11151d] shrink-0">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div
                        className="text-[11px] font-medium accent-transition"
                        style={{ color: isCurrent ? "var(--accent)" : "var(--muted)" }}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </div>
                      <div className="text-[14px] font-medium text-[var(--text)] truncate leading-tight">
                        {s.title}
                      </div>
                    </div>

                    {/* Thin auto-advance progress bar along active item */}
                    {isCurrent && (
                      <span
                        key={`rfill-${idx}-${paused ? "p" : "r"}`}
                        className={`absolute bottom-0 inset-x-0 h-[2px] ${
                          !paused && !reducedMotion ? "hero-progress-fill" : ""
                        }`}
                        style={{ backgroundColor: "var(--accent)" }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
