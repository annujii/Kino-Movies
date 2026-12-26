import PrivacyControls from "@/components/PrivacyControls";

export const metadata = {
  title: "Privacy & Cookies Policy",
  description:
    "How KINOMOVIES uses optional first-party cookies for interest-based recommendations and privacy-first analytics with zero personal data collection.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="page-shell pt-28 pb-16 max-w-4xl space-y-10">
      <div className="space-y-3 border-b border-[var(--line)] pb-6">
        <h1 className="section-heading">Privacy &amp; Cookies</h1>
        <p className="text-[16px] text-[var(--text-2)] leading-[1.7]">
          KINOMOVIES collects no accounts, passwords, phone numbers, or email addresses. Optional
          first-party cookies stay lightweight and anonymous so you control what gets remembered.
        </p>
      </div>

      <PrivacyControls />

      <div className="space-y-6 text-[15px] leading-[1.75] text-[var(--text-2)]">
        <section className="space-y-2">
          <h2 className="font-editorial text-[26px] text-[var(--text)]">What cookies we store</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <code className="text-[var(--accent)]">kino_consent</code> — stores your consent
              selection (<code className="text-[var(--text)]">essential</code>,{" "}
              <code className="text-[var(--text)]">personalization</code>,{" "}
              <code className="text-[var(--text)]">analytics</code>) for up to 180 days with{" "}
              <code>SameSite=Lax</code>.
            </li>
            <li>
              <code className="text-[var(--accent)]">kino_prefs</code> (optional, only after your
              consent) — stores only your top genres, preferred languages, and format preference
              (Movie / Series / Anime) so the home page can display <em>Picked for you</em>.
            </li>
            <li>
              <strong>Cloudflare Web Analytics</strong> (optional, only after your consent) —
              cookie-free, aggregated page view and performance metrics without tracking individual
              users.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-editorial text-[26px] text-[var(--text)]">
            Local browser storage
          </h2>
          <p>
            Your Watchlist, Continue Watching history, and Episode Tracker progress are stored
            locally in your browser&apos;s <code>localStorage</code> and never uploaded to any
            server database.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-editorial text-[26px] text-[var(--text)]">
            Third-party video embeds
          </h2>
          <p>
            KINOMOVIES does not host video files. When you click <em>Play now</em>, third-party
            streaming embed providers load inside a player frame with an optional{" "}
            <strong>Shield</strong> toggle to block popup tabs and redirect ads whenever needed. Those
            external players have their own privacy policies and cookies.
          </p>
        </section>
      </div>
    </div>
  );
}
