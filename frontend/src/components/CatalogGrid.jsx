import Link from "next/link";
import MovieCard from "./MovieCard";

export default function CatalogGrid({
  items = [],
  error = null,
  preferredLang = "",
  emptyText = "No titles matched your selection.",
}) {
  if (error) {
    return (
      <div className="py-16 border-t border-b border-[var(--line)] text-center space-y-4">
        <h3 className="font-serif font-normal text-[32px] text-[var(--text)]">
          Unable to load catalog
        </h3>
        <p className="text-[16px] text-[var(--muted)] max-w-md mx-auto">{error}</p>
        <div className="pt-2">
          <Link href="/" className="btn-primary">
            Retry home
          </Link>
        </div>
      </div>
    );
  }

  if (!items || items.length === 0) {
    return (
      <div className="py-16 border-t border-b border-[var(--line)] text-center space-y-4">
        <h3 className="font-serif font-normal text-[32px] text-[var(--text)]">{emptyText}</h3>
        <p className="text-[16px] text-[var(--muted)]">
          Try clearing filters or searching with a different keyword.
        </p>
        <div className="pt-2">
          <Link href="/catalog" className="btn-secondary">
            Browse full catalog
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-x-4 sm:gap-y-7 animate-fade-in">
      {items.map((item) => (
        <MovieCard
          key={`${item.media_type}-${item.id}`}
          item={item}
          preferredLang={preferredLang}
        />
      ))}
    </div>
  );
}
