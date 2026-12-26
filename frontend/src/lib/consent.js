"use client";

const CONSENT_COOKIE = "kino_consent";
const PREFS_COOKIE = "kino_prefs";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 180; // 180 days

function isBrowser() {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function readCookie(name) {
  if (!isBrowser()) return null;
  try {
    const prefix = `${name}=`;
    const parts = document.cookie.split(";");
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function writeCookie(name, value, maxAge = MAX_AGE_SECONDS) {
  if (!isBrowser()) return;
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  } catch {
    // ignore
  }
}

function deleteCookie(name) {
  if (!isBrowser()) return;
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  } catch {
    // ignore
  }
}

function emitChange() {
  if (!isBrowser()) return;
  window.dispatchEvent(new Event("kino-consent-change"));
}

export function getConsent() {
  const raw = readCookie(CONSENT_COOKIE);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    return {
      essential: true,
      personalization: Boolean(parsed.personalization),
      analytics: Boolean(parsed.analytics),
      updatedAt: Number(parsed.updatedAt || 0),
    };
  } catch {
    return null;
  }
}

export function hasPersonalizationConsent() {
  const c = getConsent();
  return Boolean(c?.personalization);
}

export function hasAnalyticsConsent() {
  const c = getConsent();
  return Boolean(c?.analytics);
}

export function saveConsent({ personalization = false, analytics = false } = {}) {
  const payload = {
    essential: true,
    personalization: Boolean(personalization),
    analytics: Boolean(analytics),
    updatedAt: Date.now(),
  };
  writeCookie(CONSENT_COOKIE, JSON.stringify(payload));
  if (!payload.personalization) {
    deleteCookie(PREFS_COOKIE);
  }
  emitChange();
  return payload;
}

export function getInterestPrefs() {
  if (!hasPersonalizationConsent()) return null;
  const raw = readCookie(PREFS_COOKIE);
  if (!raw) return { genres: {}, langs: {}, formats: {} };
  try {
    const parsed = JSON.parse(raw);
    return {
      genres: typeof parsed?.genres === "object" && parsed.genres ? parsed.genres : {},
      langs: typeof parsed?.langs === "object" && parsed.langs ? parsed.langs : {},
      formats: typeof parsed?.formats === "object" && parsed.formats ? parsed.formats : {},
    };
  } catch {
    return { genres: {}, langs: {}, formats: {} };
  }
}

function trimTop(mapObj, limit) {
  return Object.fromEntries(
    Object.entries(mapObj || {})
      .filter(([k, v]) => k && Number(v) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, limit)
  );
}

export function recordInterest({ genre = "", language = "", mediaType = "" } = {}) {
  if (!hasPersonalizationConsent()) return;
  const prefs = getInterestPrefs() || { genres: {}, langs: {}, formats: {} };

  if (genre && genre !== "Movie" && genre !== "Series") {
    const clean = String(genre).split("&")[0].trim();
    if (clean) prefs.genres[clean] = (Number(prefs.genres[clean]) || 0) + 1;
  }
  if (language) {
    const clean = String(language).trim();
    if (clean) prefs.langs[clean] = (Number(prefs.langs[clean]) || 0) + 1;
  }
  if (mediaType && ["movie", "tv", "anime"].includes(mediaType)) {
    prefs.formats[mediaType] = (Number(prefs.formats[mediaType]) || 0) + 1;
  }

  const compact = {
    genres: trimTop(prefs.genres, 4),
    langs: trimTop(prefs.langs, 3),
    formats: trimTop(prefs.formats, 3),
  };
  writeCookie(PREFS_COOKIE, JSON.stringify(compact));
  emitChange();
}

export function getTopInterestSummary() {
  const prefs = getInterestPrefs();
  if (!prefs) return null;
  const topGenre = Object.entries(prefs.genres).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const topLang = Object.entries(prefs.langs).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const topFormat = Object.entries(prefs.formats).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  if (!topGenre && !topLang && !topFormat) return null;
  return { topGenre, topLang, topFormat, raw: prefs };
}

export function clearInterestCookies() {
  deleteCookie(PREFS_COOKIE);
  emitChange();
}

export function resetAllCookies() {
  deleteCookie(CONSENT_COOKIE);
  deleteCookie(PREFS_COOKIE);
  emitChange();
}
