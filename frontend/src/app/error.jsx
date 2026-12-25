"use client";

import Link from "next/link";

export default function GlobalError({ error, reset }) {
  return (
    <div className="page-shell min-h-[70vh] pt-28 flex items-center justify-center">
      <div className="max-w-md w-full text-center space-y-5">
        <h1 className="font-serif font-normal text-[48px] leading-none text-[var(--text)]">
          Something went wrong
        </h1>
        <p className="text-[16px] text-[var(--muted)] leading-[1.7]">
          {error?.message || "An unexpected error occurred while loading this page."}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button type="button" onClick={() => reset?.()} className="btn-primary">
            Try again
          </button>
          <Link href="/" className="btn-secondary">
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
