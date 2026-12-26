import Link from "next/link";
import { notFound } from "next/navigation";
import MovieCard from "@/components/MovieCard";
import WatchPlayer from "@/components/WatchPlayer";
import WatchInteractions from "@/components/WatchInteractions";
import WatchlistButton from "@/components/WatchlistButton";
import SeasonEpisodePicker from "@/components/SeasonEpisodePicker";
import { StillsViewer, TrailerButton } from "@/components/MediaExtras";
import { fetchDetails } from "@/lib/api";
import { SITE_URL, formatRuntime } from "@/lib/constants";
import { buildBreadcrumbSchema, buildMediaSchema, safeJsonLd } from "@/lib/schema";

export async function generateMetadata({ params }) {
  const { type, id } = await params;
  if (!["movie", "tv"].includes(type)) {
    return { title: "Not Found" };
  }
  const { data } = await fetchDetails(type, id);
  if (!data) {
    return {
      title: "Watch Title",
      description: "Stream movies and TV series online on KINOMOVIES.",
    };
  }
  const year = data.year ? ` (${data.year})` : "";
  const description =
    data.overview ||
    `Watch ${data.title}${year} with multi-server streaming on KINOMOVIES.`;
  return {
    title: `Watch ${data.title}${year}${type === "tv" ? " — All Seasons & Episode Guide" : ""}`,
    description,
    alternates: { canonical: `/watch/${type}/${id}` },
    keywords: [
      `${data.title.toLowerCase()} ${type === "tv" ? "all seasons episode guide" : "movie details"}`,
      `${data.title.toLowerCase()} ${data.year || ""} watch guide`.trim(),
    ],
    openGraph: {
      title: `Watch ${data.title}${year}`,
      description,
      url: `${SITE_URL}/watch/${type}/${id}`,
      images:
        data.poster_hd || data.poster_url
          ? [data.poster_hd || data.poster_url]
          : [],
      type: "website",
      locale: "en_IN",
    },
    twitter: {
      card: "summary_large_image",
      title: `Watch ${data.title}${year}`,
      description,
      images:
        data.poster_hd || data.poster_url
          ? [data.poster_hd || data.poster_url]
          : [],
    },
  };
}

export default async function WatchPage({ params, searchParams }) {
  const { type, id } = await params;
  const sp = (await searchParams) || {};
  if (!["movie", "tv"].includes(type) || !/^\d+$/.test(String(id))) {
    notFound();
  }

  const rawSeason = sp.s;
  const parsedSeason = rawSeason !== undefined && rawSeason !== "" ? Number(rawSeason) : 1;
  const season = Number.isFinite(parsedSeason) ? Math.max(0, Math.floor(parsedSeason)) : 1;
  const episode = Math.max(1, Number(sp.e || 1) || 1);
  const selectedLang = sp.lang || "";
  const initialSrv = Math.max(0, Number(sp.srv || 0) || 0);

  const { data: info, error, status } = await fetchDetails(type, id, {
    includeStreams: true,
    season,
    episode,
    preferredLang: selectedLang,
  });

  if (status === 404) notFound();

  if (!info) {
    return (
      <div className="page-shell pt-28 pb-20">
        <div className="hairline-t hairline-b py-16 text-center space-y-4">
          <h1 className="section-heading">Could not load this title</h1>
          <p className="text-[15px] text-[var(--muted)]">
            {error || "Please try again shortly."}
          </p>
          <div className="pt-2">
            <Link href="/" className="btn-primary inline-flex">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const runtimeLabel = formatRuntime(info.runtime);
  const servers = info.servers || [];
  const initialEpisodes = info.initial_episodes || [];
  const currentEpisodeObj =
    type === "tv"
      ? initialEpisodes.find((ep) => ep.episode_number === episode) || null
      : null;
  const schema = buildMediaSchema(info, type);
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: type === "tv" ? "Series" : "Movies", url: type === "tv" ? "/series" : "/movies" },
    { name: info.title, url: `/watch/${type}/${id}` },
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
            <Link
              href={type === "tv" ? "/series" : "/movies"}
              className="hover:text-[var(--text)] transition-colors"
            >
              {type === "tv" ? "Series" : "Movies"}
            </Link>
            {info.genres?.[0] && (
              <>
                <span aria-hidden="true">/</span>
                <Link
                  href={`/genre/${info.genres[0]
                    .toLowerCase()
                    .replace(/&/g, "and")
                    .replace(/\s+/g, "-")}`}
                  className="hover:text-[var(--accent)] transition-colors"
                >
                  {info.genres[0]}
                </Link>
              </>
            )}
          </nav>

          <h1 className="font-editorial text-[36px] sm:text-[48px] leading-[1.05] text-[var(--text)]">
            {info.title}
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[var(--text-2)]">
            {info.rating > 0 && (
              <span className="font-semibold text-[var(--accent)]">
                ★ {info.rating.toFixed(1)}
              </span>
            )}
            {info.year && <span>{info.year}</span>}
            {runtimeLabel && (
              <span>{type === "tv" ? `${runtimeLabel}/ep` : runtimeLabel}</span>
            )}
            {info.audio_badge && (
              <span className="text-[var(--accent)]">{info.audio_badge}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <a href="#details" className="btn-secondary py-2.5 px-4 text-[14px]">
            Info &amp; cast ↓
          </a>
        </div>
      </header>

      {/* Split-Theater Stage + Sidebar + Detailed Seasons/Parts */}
      <WatchPlayer
        item={info}
        servers={servers}
        season={season}
        episode={episode}
        seasons={info.seasons || []}
        initialEpisodes={initialEpisodes}
        episodeCount={initialEpisodes.length}
        currentEpisodeTitle={currentEpisodeObj?.name || ""}
        collection={info.collection || null}
        recommendations={info.recommendations || []}
        episodeGroups={info.episode_groups || []}
        selectedLang={selectedLang}
        initialServerIdx={initialSrv}
      >
        {type === "movie" && info.collection?.parts?.length > 1 && (
          <section id="parts" className="pt-8 hairline-t space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="section-heading">{info.collection.name}</h2>
              <span className="text-[14px] text-[var(--muted)]">
                {info.collection.parts.length} parts
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-x-4 sm:gap-y-7">
              {info.collection.parts.map((part, idx) => {
                const isCurrent = String(part.id) === String(info.id);
                return (
                  <div key={part.id} className="space-y-2">
                    <div
                      className={`text-[13px] ${
                        isCurrent ? "text-[var(--accent)] font-medium" : "text-[var(--muted)]"
                      }`}
                    >
                      Part {idx + 1}
                      {isCurrent ? " · Playing" : ""}
                    </div>
                    <MovieCard item={part} />
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </WatchPlayer>

      {/* Open Editorial Synopsis & Actions */}
      <section className="pt-8 hairline-t flex flex-col sm:flex-row gap-7 items-start">
        {(info.poster_hd || info.poster_url) && (
          <div className="w-[150px] shrink-0 hidden sm:block">
            <div className="poster-shell">
              <img
                src={info.poster_hd || info.poster_url}
                alt={info.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        )}
        <div className="flex-1 min-w-0 space-y-4">
          {info.tagline && (
            <p className="font-editorial text-[24px] leading-snug text-[var(--accent)]">
              {info.tagline}
            </p>
          )}
          <p className="text-[16px] leading-[1.7] text-[var(--text-2)] max-w-3xl">
            {info.overview || "No synopsis available for this title yet."}
          </p>
          {info.genres && info.genres.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {info.genres.map((g) => (
                <Link
                  key={g}
                  href={`/genre/${g
                    .toLowerCase()
                    .replace(/&/g, "and")
                    .replace(/\s+/g, "-")}`}
                  className="px-3.5 py-1.5 rounded-full border border-[var(--line)] text-[13px] text-[var(--text-2)] hover:border-[var(--accent)] hover:text-[var(--text)] transition-colors"
                >
                  {g}
                </Link>
              ))}
              {info.status && (
                <span className="text-[13px] text-[var(--muted)] pl-2">
                  {info.status}
                </span>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <WatchlistButton item={info} />
            <TrailerButton trailerKey={info.trailer_key} title={info.title} />
            {type === "tv" && info.number_of_seasons && (
              <span className="text-[14px] text-[var(--muted)] pl-1">
                {info.number_of_seasons}{" "}
                {info.number_of_seasons === 1 ? "season" : "seasons"} ·{" "}
                {info.number_of_episodes || "?"}{" "}
                {info.number_of_episodes === 1 ? "episode" : "episodes"}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Official India Streaming Availability */}
      {info.india_ott?.providers?.length > 0 && (
        <section className="pt-8 hairline-t space-y-5">
          <h2 className="section-heading">Streaming availability (India)</h2>
          <div className="flex flex-wrap gap-6">
            {info.india_ott.providers.map((wp) => (
              <div key={wp.name} className="inline-flex items-center gap-3">
                {wp.logo_url && (
                  <img
                    src={wp.logo_url}
                    alt={wp.name}
                    className="w-9 h-9 rounded-[10px] object-cover shrink-0 border border-[var(--line)]"
                    loading="lazy"
                  />
                )}
                <div className="leading-snug">
                  <div className="text-[14px] font-medium text-[var(--text)]">
                    {wp.name}
                  </div>
                  <div className="text-[12px] text-[var(--muted)]">
                    {wp.type}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Reaction, Local Note & Share */}
      <WatchInteractions mediaType={type} tmdbId={info.id} title={info.title} />

      {/* Stills & Screenshots */}
      <StillsViewer stills={info.stills || []} title={info.title} />

      {/* Details & Cast (flat, open grid with hairlines) */}
      <section id="details" className="pt-8 hairline-t space-y-8">
        <h2 className="section-heading">About {info.title}</h2>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6 text-[15px]">
          {info.directors?.length > 0 && (
            <div className="pb-4 hairline-b space-y-1">
              <dt className="text-[13px] text-[var(--muted)]">
                {type === "tv" ? "Created by" : "Director"}
              </dt>
              <dd className="text-[var(--text)]">{info.directors.join(", ")}</dd>
            </div>
          )}
          {info.writers?.length > 0 && (
            <div className="pb-4 hairline-b space-y-1">
              <dt className="text-[13px] text-[var(--muted)]">Writers</dt>
              <dd className="text-[var(--text)]">{info.writers.join(", ")}</dd>
            </div>
          )}
          {info.release_date && (
            <div className="pb-4 hairline-b space-y-1">
              <dt className="text-[13px] text-[var(--muted)]">Release date</dt>
              <dd className="text-[var(--text)]">{info.release_date}</dd>
            </div>
          )}
          {info.countries?.length > 0 && (
            <div className="pb-4 hairline-b space-y-1">
              <dt className="text-[13px] text-[var(--muted)]">Country</dt>
              <dd className="text-[var(--text)]">{info.countries.join(", ")}</dd>
            </div>
          )}
          <div className="pb-4 hairline-b space-y-1">
            <dt className="text-[13px] text-[var(--muted)]">Format</dt>
            <dd className="text-[var(--text)]">
              {type === "tv" ? "TV series" : "Feature film"}
            </dd>
          </div>
          {info.languages?.length > 0 && (
            <div className="pb-4 hairline-b space-y-1">
              <dt className="text-[13px] text-[var(--muted)]">
                Available audio
              </dt>
              <dd className="text-[var(--text)]">
                {info.languages.slice(0, 6).join(", ")}
              </dd>
            </div>
          )}
        </dl>

        {info.cast && info.cast.length > 0 && (
          <div className="space-y-5 pt-2">
            <h3 className="font-editorial text-[28px] leading-none text-[var(--text)]">
              Top cast
            </h3>
            <div className="flex gap-6 overflow-x-auto no-scrollbar pb-2">
              {info.cast.map((person) => (
                <div
                  key={`${person.id}-${person.name}`}
                  className="shrink-0 w-[108px] text-center space-y-2.5"
                >
                  <div className="w-20 h-20 mx-auto rounded-full overflow-hidden bg-[#11151d] border border-[var(--line)]">
                    {person.profile_url ? (
                      <img
                        src={person.profile_url}
                        alt={person.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-editorial text-[26px] text-[var(--accent)]">
                        {person.name.charAt(0)}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[13px] font-medium text-[var(--text)] line-clamp-1">
                      {person.name}
                    </div>
                    <div className="text-[12px] text-[var(--muted)] line-clamp-1">
                      {person.character}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Recommendations */}
      {info.recommendations && info.recommendations.length > 0 && (
        <section id="similar" className="pt-8 hairline-t space-y-6">
          <h2 className="section-heading">You might also like</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-x-4 sm:gap-y-7">
            {info.recommendations.slice(0, 10).map((rec) => (
              <MovieCard key={`${rec.media_type}-${rec.id}`} item={rec} />
            ))}
          </div>
        </section>
      )}

      {schema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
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
