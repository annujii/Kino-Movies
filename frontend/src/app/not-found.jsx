import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page-shell min-h-[70vh] pt-28 flex items-center justify-center">
      <div className="max-w-md w-full text-center space-y-5">
        <div className="font-serif font-normal text-[96px] leading-none" style={{ color: "var(--accent)" }}>
          404
        </div>
        <h1 className="font-serif font-normal text-[36px] leading-tight text-[var(--text)]">
          Page not found
        </h1>
        <p className="text-[16px] text-[var(--muted)] leading-[1.7]">
          The movie, series, or page you are looking for does not exist or may have moved.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link href="/" className="btn-primary">
            Back to home
          </Link>
          <Link href="/catalog" className="btn-secondary">
            Explore catalog
          </Link>
        </div>
      </div>
    </div>
  );
}
