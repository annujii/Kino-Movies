"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getConsent, saveConsent } from "@/lib/consent";

export default function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [personalization, setPersonalization] = useState(true);
  const [analytics, setAnalytics] = useState(true);

  useEffect(() => {
    const sync = () => {
      const existing = getConsent();
      setVisible(!existing);
    };
    // Tiny delay so hero paints instantly before banner slides in
    const timer = setTimeout(sync, 700);
    window.addEventListener("kino-consent-change", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("kino-consent-change", sync);
    };
  }, []);

  if (!visible) return null;

  function handleAcceptAll() {
    saveConsent({ personalization: true, analytics: true });
    setVisible(false);
  }

  function handleEssentialOnly() {
    saveConsent({ personalization: false, analytics: false });
    setVisible(false);
  }

  function handleSaveCustom() {
    saveConsent({ personalization, analytics });
    setVisible(false);
  }

  return (
    <aside
      role="dialog"
      aria-label="Cookie preferences"
      className="fixed bottom-4 inset-x-3 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-[440px] z-[125] rounded-2xl border border-white/16 p-4 sm:p-5 shadow-2xl animate-fade-in"
      style={{ backgroundColor: "#0B0F17" }}
    >
      <div className="space-y-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[var(--text)]">
              Cookies &amp; recommendations
            </h2>
            <Link
              href="/privacy"
              prefetch={false}
              className="text-[12.5px] text-[var(--accent)] hover:underline shrink-0"
            >
              Privacy policy
            </Link>
          </div>
          <p className="text-[13px] leading-[1.55] text-[var(--text-2)]">
            Hum lightweight first-party cookies use karte hain taaki aapke favourite genres &amp;
            languages ke hisaab se{" "}
            <strong className="text-[var(--text)] font-semibold">Picked for you</strong> suggestions
            dikha sakein. Zero personal data, no login.
          </p>
        </div>

        {manageOpen && (
          <div className="space-y-2.5 pt-2.5 border-t border-[var(--line)] text-[13px]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-[var(--text)]">Essential cookies</div>
                <div className="text-[12px] text-[var(--muted)]">Consent preference saving</div>
              </div>
              <span className="text-[12px] text-[#8EF0B8] font-medium shrink-0">Always on</span>
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-medium text-[var(--text)]">Interest &amp; personalization</div>
                <div className="text-[12px] text-[var(--muted)]">Top genres &amp; language tastes</div>
              </div>
              <input
                type="checkbox"
                checked={personalization}
                onChange={(e) => setPersonalization(e.target.checked)}
                className="w-4 h-4 accent-[#FFC46B] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-medium text-[var(--text)]">Aggregated analytics</div>
                <div className="text-[12px] text-[var(--muted)]">Anonymous page popularity</div>
              </div>
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="w-4 h-4 accent-[#FFC46B] shrink-0"
              />
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {manageOpen ? (
            <button
              type="button"
              onClick={handleSaveCustom}
              className="btn-primary !py-2 !px-4 !text-[13px] flex-1"
            >
              Save choices
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAcceptAll}
              className="btn-primary !py-2 !px-4 !text-[13px] flex-1"
            >
              Accept all
            </button>
          )}
          <button
            type="button"
            onClick={handleEssentialOnly}
            className="btn-secondary !py-2 !px-3.5 !text-[13px]"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={() => setManageOpen((v) => !v)}
            className="px-2.5 py-2 text-[12.5px] text-[var(--muted)] hover:text-[var(--text)] transition-colors"
          >
            {manageOpen ? "Hide" : "Manage"}
          </button>
        </div>
      </div>
    </aside>
  );
}
