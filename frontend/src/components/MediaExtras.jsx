"use client";

import { useState } from "react";

export function TrailerButton({ trailerKey, title }) {
  const [open, setOpen] = useState(false);
  if (!trailerKey) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-secondary py-2.5 px-5 text-[14px]"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z" />
        </svg>
        Trailer
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-4xl rounded-[14px] overflow-hidden border border-[var(--line)] bg-[var(--bg)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 hairline-b">
              <span className="font-editorial text-[24px] leading-none text-[var(--text)] truncate">
                {title} — Official trailer
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-9 h-9 rounded-full border border-[var(--line)] text-[var(--text)] hover:border-[var(--text)] flex items-center justify-center transition-colors"
                aria-label="Close trailer"
              >
                ×
              </button>
            </div>
            <div className="aspect-video bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&rel=0`}
                title={`${title} Trailer`}
                className="w-full h-full border-0"
                allow="autoplay; fullscreen; encrypted-media"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function StillsViewer({ stills = [], title = "" }) {
  const [idx, setIdx] = useState(0);
  if (!stills || stills.length === 0) return null;
  const active = stills[idx] || stills[0];

  return (
    <section id="screenshots" className="pt-8 hairline-t space-y-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="section-heading">Stills &amp; frames</h2>
        <span className="text-[14px] text-[var(--muted)]">
          {idx + 1} / {stills.length}
        </span>
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-[14px] bg-black border border-[var(--line)]">
        <img
          src={active.url}
          alt={`${title} still ${idx + 1}`}
          className="w-full h-full object-cover"
          loading="lazy"
        />
        {stills.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setIdx((i) => (i - 1 + stills.length) % stills.length)}
              aria-label="Previous still"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full nav-pill text-[var(--text)] hover:border-[var(--accent)] transition-colors flex items-center justify-center text-xl"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => setIdx((i) => (i + 1) % stills.length)}
              aria-label="Next still"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full nav-pill text-[var(--text)] hover:border-[var(--accent)] transition-colors flex items-center justify-center text-xl"
            >
              ›
            </button>
          </>
        )}
      </div>

      {stills.length > 1 && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          {stills.map((s, i) => (
            <button
              key={s.thumb_url}
              type="button"
              onClick={() => setIdx(i)}
              className={`relative aspect-video rounded-[10px] overflow-hidden border transition-opacity ${
                i === idx
                  ? "border-[var(--accent)] opacity-100"
                  : "border-[var(--line)] opacity-60 hover:opacity-100"
              }`}
            >
              <img
                src={s.thumb_url}
                alt={`Thumbnail ${i + 1}`}
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
