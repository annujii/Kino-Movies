import Link from "next/link";
import { notFound } from "next/navigation";
import AnimeCard from "@/components/AnimeCard";
import AnimePlayer from "@/components/AnimePlayer";
import { TrailerButton } from "@/components/MediaExtras";
import { API_BASE } from "@/lib/constants";
import { buildAnimeSchema, buildBreadcrumbSchema, safeJsonLd } from "@/lib/schema";

async function fetchAnimeDetails(id, ep = 1, audio = "sub") {
  try {
    const res = await fetch(
      `${API_BASE}/api/anime/details/${encodeURIComponent(id)}?ep=${ep}&audio=${audio}`,
      { cache: "no-store" }
    );
    if (res.status === 404) return { data: null, status: 404 };
    if (!res.ok) return { data: null, status: res.status };
    return { data: await res.json(), status: 200 };
  } catch {
    return { data: null, status: 503 };
  }
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const { data } = await fetchAnimeDetails(id, 1, "sub");
  if (!data) return { title: "Watch Anime" };
  const seasonCount = data.seasons_chain?.length || 1;
  return {
    title: `${data.title} Watch Order — All Seasons, Movies & Episodes (Sub & Dub)`,
    description:
      data.overview ||
      `Complete ${data.title} watch order with ${seasonCount} linked seasons/parts, episode list, and Sub & Dub switcher on KINOMOVIES.`,
    keywords: [
      `${data.title.toLowerCase()} watch order`,
      `${data.title.toLowerCase()} all seasons and movies`,
      `${data.title.toLowerCase()} episode list sub dub`,
    ],
    alternates: { canonical: `/anime/${id}` },
    openGraph: {
      title: `${data.title} Watch Order — Seasons & Episodes`,
      description: data.overview || `Complete ${data.title} seasons & movies guide.`,
      images: data.poster_hd || data.poster_url ? [data.poster_hd || data.poster_url] : [],
      type: "website",
    },
  };
}

function formatCountdown(seconds) {
  if (!seconds || seconds <= 0) return null;
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  if (d > 0) return `${d}d ${h}h`;
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

export default async function AnimeWatchPage({ params, searchParams }) {
  const { id } = await params;
  const sp = (await searchParams) || {};
  if (!/^\d+$/.test(String(id))) notFound();
  const ep = Math.max(1, Number(sp.ep || 1) || 1);
  const audio = (sp.audio || "sub").toLowerCase() === "dub" ? "dub" : "sub";

  const { data: anime, status } = await fetchAnimeDetails(id, ep, audio);
  if (status === 404) notFound();

  if (!anime) {
    return (
      <div className="page-shell pt-28 pb-20">
        <div className="hairline-t hairline-b py-16 text-center space-y-4">
          <h1 className="section-heading">Anime could not be loaded</h1>
          <p className="text-[15px] text-[var(--muted)]">
            Catalog service is temporarily busy. Please try again.
          </p>
          <div className="pt-2">
            <Link href="/anime" className="btn-primary inline-flex">
              Back to Anime
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const countdown = formatCountdown(anime.next_airing?.time_until_airing);
  const animeSchema = buildAnimeSchema(anime);
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Anime", url: "/anime" },
    { name: anime.title, url: `/anime/${anime.id}` },
  ]);

  return (
    <div className="page-shell pt-28 pb-16 space-y-10 animate-fade-in">
      {/* Compact Title Header Bar */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 hairline-b">
        <div className="min-w-0 space-y-2">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--muted)]"
          >
            <Link href="/" className="hover:text-[var(--text)] transition-colors">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/anime" className="hover:text-[var(--text)] transition-colors">
              Anime
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--accent)] truncate max-w-[260px]">
              {anime.current_season_label || "Season 1"}
            </span>
          </nav>

          <h1 className="font-editorial text-[36px] sm:text-[48px] leading-[1.05] text-[var(--text)] truncate">
            {anime.title}
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[var(--text-2)]">
            {anime.rating > 0 && (
              <span className="font-semibold text-[var(--accent)]">
                ★ {anime.rating.toFixed(1)}
              </span>
            )}
            <span>{anime.format || "TV"}</span>
            {anime.available_episodes && (
              <span>{anime.available_episodes} episodes</span>
            )}
            {anime.year && <span>{anime.year}</span>}
            {anime.next_airing && countdown && (
              <span className="text-[var(--accent)]">
                Episode {anime.next_airing.episode} in {countdown}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <TrailerButton trailerKey={anime.trailer_key} title={anime.title} />
          {anime.hindi_youtube_search && (
            <a
              href={anime.hindi_youtube_search}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary py-2.5 px-4 text-[14px]"
            >
              Hindi Dub ↗
            </a>
          )}
        </div>
      </header>

      {/* Split-Theater Player + Episode Queue + Live Servers */}
      <AnimePlayer
        anime={anime}
        servers={anime.servers || []}
        currentEpisode={ep}
        totalEpisodes={anime.available_episodes || 12}
        episodesList={anime.episodes_list || []}
        seasonsChain={anime.seasons_chain || []}
        currentSeasonLabel={anime.current_season_label || "Season 1"}
        audio={audio}
      />

      {/* Open Editorial Details */}
      <section className="pt-8 hairline-t flex flex-col sm:flex-row gap-7 items-start">
        {(anime.poster_hd || anime.poster_url) && (
          <div className="w-[150px] shrink-0 hidden sm:block">
            <div className="poster-shell">
              <img
                src={anime.poster_hd || anime.poster_url}
                alt={anime.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        )}
        <div className="flex-1 min-w-0 space-y-4">
          {anime.romaji_title && anime.romaji_title !== anime.title && (
            <p className="text-[14px] text-[var(--muted)]">{anime.romaji_title}</p>
          )}
          <p className="text-[16px] leading-[1.7] text-[var(--text-2)] max-w-3xl">
            {anime.overview || "Watch all episodes in HD with Sub & Dub switching."}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {anime.genres?.map((g) => (
              <Link
                key={g}
                href={`/anime?genre=${encodeURIComponent(g)}`}
                className="px-3.5 py-1.5 rounded-full border border-[var(--line)] text-[13px] text-[var(--text-2)] hover:border-[var(--accent)] hover:text-[var(--text)] transition-colors"
              >
                {g}
              </Link>
            ))}
            {anime.studios?.[0] && (
              <span className="text-[14px] text-[var(--muted)] pl-2">
                Studio: {anime.studios[0]}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Linked Seasons / Prequels / Sequels */}
      {anime.relations?.length > 0 && (
        <section className="pt-8 hairline-t space-y-6">
          <h2 className="section-heading">Related seasons &amp; parts</h2>
          <div className="flex gap-5 overflow-x-auto no-scrollbar pb-2">
            {anime.relations.map((rel) => (
              <Link
                key={`${rel.id}-${rel.relation_type}`}
                href={`/anime/${rel.id}`}
                className="poster-card shrink-0 w-[160px] space-y-2.5"
              >
                <div className="poster-shell">
                  {rel.poster_url ? (
                    <img
                      src={rel.poster_url}
                      alt={rel.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : null}
                </div>
                <div className="space-y-0.5">
                  <div className="text-[12px] text-[var(--accent)] truncate">
                    {rel.relation_type}
                  </div>
                  <div className="font-editorial text-[22px] leading-tight text-[var(--text)] line-clamp-1">
                    {rel.title}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Characters */}
      {anime.characters?.length > 0 && (
        <section className="pt-8 hairline-t space-y-6">
          <h2 className="section-heading">Characters</h2>
          <div className="flex gap-6 overflow-x-auto no-scrollbar pb-2">
            {anime.characters.map((ch) => (
              <div
                key={ch.id || ch.name}
                className="shrink-0 w-[104px] text-center space-y-2.5"
              >
                <div className="w-20 h-20 mx-auto rounded-full overflow-hidden bg-[#11151d] border border-[var(--line)]">
                  {ch.image_url ? (
                    <img
                      src={ch.image_url}
                      alt={ch.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-editorial text-[26px] text-[var(--accent)]">
                      {ch.name.charAt(0)}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[var(--text)] line-clamp-1">
                    {ch.name}
                  </div>
                  <div className="text-[12px] text-[var(--muted)]">{ch.role}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recommendations */}
      {anime.recommendations?.length > 0 && (
        <section className="pt-8 hairline-t space-y-6">
          <h2 className="section-heading">Recommended anime</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-5 gap-y-8">
            {anime.recommendations.slice(0, 10).map((rec) => (
              <AnimeCard key={rec.id} item={rec} />
            ))}
          </div>
        </section>
      )}

      {animeSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(animeSchema) }}
        />
      )}
      {breadcrumbSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }}
        />
      )}
    </div>
  );
}
