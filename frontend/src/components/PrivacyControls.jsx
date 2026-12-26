"use client";

import { useEffect, useState } from "react";
import {
  clearInterestCookies,
  getConsent,
  getTopInterestSummary,
  resetAllCookies,
  saveConsent,
} from "@/lib/consent";
import { useUi } from "./UiProvider";

export default function PrivacyControls() {
  const { notify } = useUi();
  const [personalization, setPersonalization] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [summary, setSummary] = useState(null);

  const sync = () => {
    const c = getConsent();
    setPersonalization(Boolean(c?.personalization));
    setAnalytics(Boolean(c?.analytics));
    setSummary(getTopInterestSummary());
  };

  useEffect(() => {
    sync();
    window.addEventListener("kino-consent-change", sync);
    return () => window.removeEventListener("kino-consent-change", sync);
  }, []);

  function handleSave() {
    saveConsent({ personalization, analytics });
    notify("Cookie preferences updated.", "success");
    sync();
  }

  function handleClearInterests() {
    clearInterestCookies();
    notify("Interest cookies cleared.", "info");
    sync();
  }

  function handleResetAll() {
    resetAllCookies();
    notify("All KINOMOVIES cookies cleared.", "info");
    sync();
  }

  return (
    <div className="space-y-6 rounded-2xl border border-[var(--line)] bg-[#0B0F17] p-6">
      <div className="space-y-1">
        <h2 className="font-editorial text-[28px] leading-tight text-[var(--text)]">
          Manage your cookie preferences
        </h2>
        <p className="text-[14px] text-[var(--muted)]">
          Aap kabhi bhi apni preferences change ya delete kar sakte ho.
        </p>
      </div>

      <div className="divide-y divide-[var(--line)]">
        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-[15px] font-semibold text-[var(--text)]">Essential cookies</div>
            <div className="text-[13.5px] text-[var(--muted)]">
              Saves your consent decision (<code className="text-[var(--accent)]">kino_consent</code>). Required for settings to stick.
            </div>
          </div>
          <span className="text-[13px] font-semibold text-[#8EF0B8] shrink-0">Always active</span>
        </div>

        <label className="py-4 flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-[15px] font-semibold text-[var(--text)]">
              Interest &amp; personalization (<code className="text-[var(--accent)]">kino_prefs</code>)
            </div>
            <div className="text-[13.5px] text-[var(--muted)]">
              Remembers top genres &amp; preferred languages locally so Home can show{" "}
              <em>Picked for you</em>. No name, email, or IP is stored.
            </div>
          </div>
          <input
            type="checkbox"
            checked={personalization}
            onChange={(e) => setPersonalization(e.target.checked)}
            className="w-5 h-5 accent-[#FFC46B] shrink-0"
          />
        </label>

        <label className="py-4 flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-[15px] font-semibold text-[var(--text)]">
              Aggregated anonymous analytics
            </div>
            <div className="text-[13.5px] text-[var(--muted)]">
              Helps understand overall page popularity via privacy-first Cloudflare Web Analytics.
            </div>
          </div>
          <input
            type="checkbox"
            checked={analytics}
            onChange={(e) => setAnalytics(e.target.checked)}
            className="w-5 h-5 accent-[#FFC46B] shrink-0"
          />
        </label>
      </div>

      {summary && (
        <div className="rounded-xl border border-[var(--line)] bg-[#07090D] p-4 space-y-2 text-[13.5px]">
          <div className="font-semibold text-[var(--text)]">Your current saved taste signals</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(summary.raw?.genres || {}).map(([g, c]) => (
              <span
                key={`g-${g}`}
                className="px-3 py-1 rounded-full border border-[#FFC46B]/45 text-[#FFC46B] text-[12.5px]"
              >
                {g} · {c}
              </span>
            ))}
            {Object.entries(summary.raw?.langs || {}).map(([l, c]) => (
              <span
                key={`l-${l}`}
                className="px-3 py-1 rounded-full border border-[#8EF0B8]/45 text-[#8EF0B8] text-[12.5px]"
              >
                {l} · {c}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button type="button" onClick={handleSave} className="btn-primary !py-2.5 !px-5 !text-[14px]">
          Save preferences
        </button>
        <button
          type="button"
          onClick={handleClearInterests}
          className="btn-secondary !py-2.5 !px-4 !text-[14px]"
        >
          Clear interest cookies
        </button>
        <button
          type="button"
          onClick={handleResetAll}
          className="px-3 py-2 text-[13px] text-[#FF8A7A] hover:underline"
        >
          Reset all cookies
        </button>
      </div>
    </div>
  );
}
