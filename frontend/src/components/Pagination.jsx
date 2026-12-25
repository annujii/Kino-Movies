import Link from "next/link";

function buildPageUrl(basePath, params, page) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "" && k !== "page") {
      qs.set(k, String(v));
    }
  });
  qs.set("page", String(page));
  return `${basePath}?${qs.toString()}`;
}

function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push("...");
  for (let i = left; i <= right; i++) pages.push(i);
  if (right < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

export default function Pagination({ basePath, params = {}, currentPage = 1, totalPages = 1 }) {
  const total = Math.max(1, Number(totalPages || 1));
  const current = Math.min(Math.max(1, Number(currentPage || 1)), total);
  if (total <= 1) return null;

  const pages = getPageNumbers(current, total);

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-2 pt-10">
      {current > 1 ? (
        <Link
          href={buildPageUrl(basePath, params, current - 1)}
          prefetch={false}
          className="h-10 px-4 rounded-full border border-[var(--line)] text-[14px] font-semibold text-[var(--text-2)] hover:border-white/45 hover:text-[var(--text)] flex items-center transition"
        >
          ← Previous
        </Link>
      ) : (
        <span className="h-10 px-4 rounded-full border border-[var(--line)] text-[14px] text-[var(--muted)] opacity-50 flex items-center cursor-not-allowed">
          ← Previous
        </span>
      )}

      {pages.map((p, idx) =>
        p === "..." ? (
          <span key={`dots-${idx}`} className="px-2 text-[var(--muted)] select-none">
            …
          </span>
        ) : p === current ? (
          <span
            key={p}
            aria-current="page"
            className="h-10 min-w-[40px] px-3 rounded-full bg-[var(--text)] text-[var(--bg)] text-[14px] font-semibold flex items-center justify-center"
          >
            {p}
          </span>
        ) : (
          <Link
            key={p}
            href={buildPageUrl(basePath, params, p)}
            prefetch={false}
            className="h-10 min-w-[40px] px-3 rounded-full border border-[var(--line)] text-[14px] font-semibold text-[var(--text-2)] hover:border-white/45 hover:text-[var(--text)] flex items-center justify-center transition"
          >
            {p}
          </Link>
        )
      )}

      {current < total ? (
        <Link
          href={buildPageUrl(basePath, params, current + 1)}
          prefetch={false}
          className="h-10 px-4 rounded-full border border-[var(--line)] text-[14px] font-semibold text-[var(--text-2)] hover:border-white/45 hover:text-[var(--text)] flex items-center transition"
        >
          Next →
        </Link>
      ) : (
        <span className="h-10 px-4 rounded-full border border-[var(--line)] text-[14px] text-[var(--muted)] opacity-50 flex items-center cursor-not-allowed">
          Next →
        </span>
      )}
    </nav>
  );
}
