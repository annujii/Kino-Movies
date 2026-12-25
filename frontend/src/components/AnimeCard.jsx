import Link from "next/link";

export default function AnimeCard({ item, selected = false }) {
  if (!item) return null;
  const href = `/anime/${item.id}`;
  const rating = Number(item.rating || 0);
  const epLabel = item.episodes
    ? `${item.episodes} ${item.episodes === 1 ? "ep" : "eps"}`
    : item.next_airing?.episode
    ? `Ep ${Math.max(1, item.next_airing.episode - 1)}`
    : item.format || "TV";

  return (
    <Link
      href={href}
      prefetch={false}
      data-selected={selected ? "true" : undefined}
      className="poster-card group h-full"
    >
      <div className="poster-shell">
        {item.poster_url ? (
          <img
            src={item.poster_url}
            alt={item.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-sm text-[var(--muted)] p-4 text-center">
            {item.title}
          </div>
        )}
      </div>

      <div className="pt-1.5 sm:pt-3 space-y-0.5">
        <h3 className="card-title truncate">{item.title}</h3>
        <div className="flex items-center gap-x-1.5 sm:gap-x-2 text-[11px] sm:text-[13px] text-[var(--muted)] leading-snug whitespace-nowrap overflow-hidden">
          {rating > 0 && (
            <span className="shrink-0 accent-transition" style={{ color: "var(--accent)" }}>
              ★ {rating.toFixed(1)}
            </span>
          )}
          {item.year && <span className="shrink-0">{item.year}</span>}
          <span className="hidden sm:inline truncate">{epLabel}</span>
        </div>
        {item.primary_genre && (
          <div className="hidden sm:block text-[12px] text-[var(--muted)] truncate">
            {item.is_airing ? `Airing · ${item.primary_genre}` : item.primary_genre}
          </div>
        )}
      </div>
    </Link>
  );
}
