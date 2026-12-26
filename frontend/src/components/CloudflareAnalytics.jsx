"use client";

import { useEffect } from "react";
import { hasAnalyticsConsent } from "@/lib/consent";

const BEACON_ID = "cf-web-analytics-beacon";
const BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

function injectBeacon(token) {
  if (!token || typeof document === "undefined") return;
  if (document.getElementById(BEACON_ID)) return;

  const script = document.createElement("script");
  script.id = BEACON_ID;
  script.defer = true;
  script.src = BEACON_SRC;
  script.setAttribute("data-cf-beacon", JSON.stringify({ token, spa: true }));
  document.head.appendChild(script);
}

export default function CloudflareAnalytics({ token }) {
  useEffect(() => {
    if (!token) return;

    const sync = () => {
      if (hasAnalyticsConsent()) {
        injectBeacon(token);
      }
    };

    sync();
    window.addEventListener("kino-consent-change", sync);
    return () => {
      window.removeEventListener("kino-consent-change", sync);
    };
  }, [token]);

  return null;
}
