import WatchlistView from "@/components/WatchlistView";

export const metadata = {
  title: "Free Movie Watchlist & Episode Tracker Without Login",
  description:
    "Private browser-based movie watchlist, TV series episode tracker, personal notes, and JSON backup — zero signup or login required.",
  keywords: [
    "movie watchlist without login",
    "tv series episode tracker free browser",
    "private movie tracker local storage",
    "free watchlist app no account",
  ],
  alternates: { canonical: "/watchlist" },
};

export default function WatchlistPage() {
  return (
    <div className="page-shell pt-28 pb-16 space-y-10">
      <header className="space-y-2 pb-6 hairline-b">
        <p className="text-[14px] text-[var(--muted)]">Personal library</p>
        <h1 className="section-heading">Watchlist &amp; history</h1>
      </header>
      <WatchlistView />
    </div>
  );
}
