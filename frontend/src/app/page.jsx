import Link from "next/link";
import CatalogGrid from "@/components/CatalogGrid";
import CatalogShelf from "@/components/CatalogShelf";
import ContinueWatching from "@/components/ContinueWatching";
import HeroSpotlight from "@/components/HeroSpotlight";
import HomeLiveSync from "@/components/HomeLiveSync";
import LiveSyncBadge from "@/components/LiveSyncBadge";
import MoodDiscovery from "@/components/MoodDiscovery";
import Pagination from "@/components/Pagination";
import PickedForYou from "@/components/PickedForYou";
import RevealOnScroll from "@/components/RevealOnScroll";
import TopTenStrip from "@/components/TopTenStrip";
import {
  fetchCatalog,
  fetchHome,
} from "@/lib/api";
import { buildItemListSchema, safeJsonLd } from "@/lib/schema";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = (sp.q || "").trim();
  const page = Math.max(1, Number(sp.page || 1) || 1);
  const isHome = !q && page === 1;

  let data = { items: [], page, total_pages: 1, total_results: 0, error: null };
  let hindiAllData = null;
  let hindiSeriesData = null;
  let hindiMoviesData = null;
  let southIndianData = null;
  let kdramasData = null;
  let regionalData = null;
  let latestData = null;
  let syncStatus = null;
  let seriesData = null;
  let scifiData = null;
  let crimeData = null;
  let comedyData = null;
  let actionData = null;
  let thrillerData = null;
  let horrorData = null;
  let dramaData = null;
  let romanceData = null;
  let fantasyData = null;
  let topRatedData = null;
  let animeItems = [];

  if (isHome) {
    // 1 single fast request instead of 20+ parallel cross-origin requests!
    const { data: bundle, error } = await fetchHome();
    if (bundle && Array.isArray(bundle.trending)) {
      data = {
        items: bundle.trending,
        page: 1,
        total_pages: bundle.total_pages || 1,
        total_results: bundle.total_results || bundle.trending.length,
        error: null,
      };
      hindiAllData = { items: bundle.hindi_all || [] };
      hindiSeriesData = { items: bundle.hindi_series || [] };
      hindiMoviesData = { items: bundle.hindi_movies || [] };
      southIndianData = { items: bundle.south_indian || [] };
      kdramasData = { items: bundle.kdramas || bundle.korean || [] };
      regionalData = { items: bundle.regional_hits || [] };
      latestData = { items: bundle.latest || [] };
      syncStatus = bundle.sync_status || null;
      seriesData = { items: bundle.series || [] };
      scifiData = { items: bundle.scifi || [] };
      crimeData = { items: bundle.crime || [] };
      comedyData = { items: bundle.comedy || [] };
      actionData = { items: bundle.action || [] };
      thrillerData = { items: bundle.thriller || [] };
      horrorData = { items: bundle.horror || [] };
      dramaData = { items: bundle.drama || [] };
      romanceData = { items: bundle.romance || [] };
      fantasyData = { items: bundle.fantasy || [] };
      topRatedData = { items: bundle.top_rated || [] };
      animeItems = bundle.anime || [];
    } else {
      data = await fetchCatalog({ category: "trending", page: 1 });
      if (!data.error && error) data.error = error;
    }
  } else {
    data = await fetchCatalog({
      category: "trending",
      q: q || undefined,
      page,
    });
  }

  const schema = buildItemListSchema(
    q ? `Search Results for ${q}` : "Trending Movies & TV Series",
    data.items,
    q ? `/?q=${encodeURIComponent(q)}` : "/"
  );

  return (
    <div className="space-y-7 sm:space-y-10">
      {/* Silent background auto-sync watcher keeps Top 5, Top 10 & shelves updated hands-free */}
      {isHome && <HomeLiveSync initialLastSync={syncStatus?.last_sync_at || null} />}

      {/* Framed Fixed-Height Auto-Scrolling Top 5 Hero Card cleanly below Navbar */}
      {isHome && data.items.length > 0 && (
        <HeroSpotlight items={data.items} />
      )}

      {/* Top 10 directly below Hero — every card opens Watch page to play */}
      {isHome && data.items.length > 0 && (
        <TopTenStrip items={data.items} />
      )}

      {/* Continue Watching (shows automatically when user has history) */}
      {isHome && <ContinueWatching />}

      {/* Personalized "Picked for you" shelf (only after cookie consent) */}
      {isHome && <PickedForYou />}

      {/* Hindi Priority Shelves — front & center! */}
      {isHome && (
        <>
          <CatalogShelf
            title="Hindi web series"
            subtitle="Sabse popular Indian shows — saare seasons aur episodes ke saath."
            items={hindiSeriesData?.items}
            href="/language/hindi"
            preferredLang="hindi"
            linkLabel="Sab Hindi dekhein →"
          />

          <CatalogShelf
            title="Bollywood & Hindi movies"
            subtitle="Latest hits, blockbusters aur all-time Hindi favourites."
            items={hindiMoviesData?.items}
            href="/language/hindi"
            preferredLang="hindi"
            linkLabel="More Hindi movies →"
          />

          <RevealOnScroll>
            <CatalogShelf
              title="South Indian hits"
              subtitle="Tamil, Telugu, Malayalam aur Kannada blockbusters & series."
              items={southIndianData?.items}
              href="/language/south"
              linkLabel="Sab South dekhein →"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="K-Dramas"
              subtitle="Trending Korean series, thrillers aur binge-worthy romances."
              items={kdramasData?.items}
              href="/language/korean?type=tv"
              preferredLang="korean"
              linkLabel="Sab K-Dramas →"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Trending anime"
              subtitle="Sub & Dub anime — saare seasons aur movies ke saath."
              items={animeItems}
              href="/anime"
              kind="anime"
              linkLabel="Sab anime dekhein →"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Regional cinema"
              subtitle="Bengali, Punjabi, Marathi, Gujarati, Bhojpuri aur Urdu hits."
              items={regionalData?.items}
              href="/language/regional"
              linkLabel="Sab regional dekhein →"
            />
          </RevealOnScroll>
        </>
      )}

      {/* "Kya dekhein aaj raat?" + "Surprise me" (Hindi Hits default!) */}
      {isHome && (hindiAllData?.items?.length > 0 || data.items.length > 0) && (
        <RevealOnScroll>
          <MoodDiscovery
            initialItems={hindiAllData?.items?.length > 0 ? hindiAllData.items : data.items}
            initialKey={hindiAllData?.items?.length > 0 ? "hindi" : "trending"}
          />
        </RevealOnScroll>
      )}

      {/* Fresh releases (Hindi + English quality filtered) */}
      {isHome && latestData?.items?.length > 0 && (
        <RevealOnScroll>
          <section className="page-shell space-y-4 sm:space-y-6 pt-6 sm:pt-12 border-t border-[var(--line)]">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1">
                <h2 className="section-heading">Fresh releases</h2>
                <p className="text-[14.5px] text-[var(--muted)]">
                  Auto-synced nayi Hindi &amp; English movies aur web series.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <LiveSyncBadge initialStatus={syncStatus} compact />
                <Link href="/latest" className="btn-secondary !py-2 !px-4 !text-[14px]">
                  Sab latest dekhein
                </Link>
              </div>
            </div>

            <CatalogGrid items={latestData.items.slice(0, 12)} />
          </section>
        </RevealOnScroll>
      )}

      {/* Deep Genre, Series, Language & Anime Shelves */}
      {isHome && (
        <>
          <RevealOnScroll>
            <CatalogShelf
              title="Popular series"
              subtitle="Binge-worthy shows — complete seasons aur episode tracking."
              items={seriesData?.items}
              href="/series"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Sci-Fi & future worlds"
              subtitle="Space, time loops aur mind-blowing duniya."
              items={scifiData?.items}
              href="/genre/science-fiction"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Crime & thriller"
              subtitle="Heists, suspense aur sharp investigations."
              items={crimeData?.items}
              href="/genre/crime"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Comedy"
              subtitle="Full-on entertainment aur light-hearted laughs."
              items={comedyData?.items}
              href="/genre/comedy"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Action & adrenaline"
              subtitle="Dhamakedaar stunts aur nonstop pacing."
              items={actionData?.items}
              href="/genre/action"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Thriller & suspense"
              subtitle="Twists jo end tak guess na kar pao."
              items={thrillerData?.items}
              href="/genre/thriller"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Horror & late-night chills"
              subtitle="Raat ko dekhne layak supernatural aur psychological horror."
              items={horrorData?.items}
              href="/genre/horror"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Drama"
              subtitle="Dil ko chhoo jaane wali kahaniyan aur acclaimed cinema."
              items={dramaData?.items}
              href="/genre/drama"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Romance"
              subtitle="Chemistry, pyaar aur feel-good stories."
              items={romanceData?.items}
              href="/genre/romance"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Fantasy & adventure"
              subtitle="Epic quests, mythology aur grand worlds."
              items={fantasyData?.items}
              href="/genre/fantasy"
            />
          </RevealOnScroll>

          <RevealOnScroll>
            <CatalogShelf
              title="Top rated of all time"
              subtitle="Duniya ki sabse high-rated movies aur series."
              items={topRatedData?.items}
              href="/catalog?category=top_rated"
            />
          </RevealOnScroll>
        </>
      )}

      {/* Search / Paginated Results */}
      {(q || page > 1) && (
        <section className="page-shell pt-28 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-6">
            <div className="space-y-2">
              <h1 className="section-heading">
                {q ? `Search results for “${q}”` : `Discover — Page ${page}`}
              </h1>
              {data.total_results > 0 && (
                <p className="text-[15px] text-[var(--muted)]">
                  {data.total_results.toLocaleString()} titles
                </p>
              )}
            </div>
            <Link href="/catalog" className="btn-secondary">
              Advanced filters
            </Link>
          </div>

          <CatalogGrid
            items={data.items}
            error={data.error}
            emptyText={q ? `No titles found for "${q}".` : "No titles available right now."}
          />

          <Pagination
            basePath="/"
            params={q ? { q } : {}}
            currentPage={data.page}
            totalPages={data.total_pages}
          />
        </section>
      )}

      {schema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
        />
      )}
    </div>
  );
}
