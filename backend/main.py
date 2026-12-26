import asyncio
import hmac
import json
import logging
import os
import re
import time
from collections import OrderedDict
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import anime_api

BASE_DIR = Path(__file__).parent
ENV_FILE = BASE_DIR / ".env"
RELEASES_FILE = BASE_DIR / "hindi_releases.json"
SYNC_STATE_FILE = BASE_DIR / "sync_state.json"
PROVIDER_HEALTH_FILE = BASE_DIR / "provider_health.json"
LANG_INDEX_FILE = BASE_DIR / "lang_index.json"


def _load_env_file(path: Path) -> None:
    if not path.exists():
        return
    try:
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except Exception:
        pass


_load_env_file(ENV_FILE)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("streamhub")

TMDB_API_KEY = os.getenv("TMDB_API_KEY", "").strip()
TMDB_READ_ACCESS_TOKEN = os.getenv("TMDB_READ_ACCESS_TOKEN", "").strip()
# Auto-promote JWT-style v4 Read Access Token if pasted into TMDB_API_KEY
if not TMDB_READ_ACCESS_TOKEN and TMDB_API_KEY.count(".") == 2 and TMDB_API_KEY.startswith("eyJ"):
    TMDB_READ_ACCESS_TOKEN = TMDB_API_KEY
    TMDB_API_KEY = ""
ADMIN_TOKEN = os.getenv("ADMIN_TOKEN", "").strip()
TMDB_BASE = "https://api.themoviedb.org/3"


class _SecretRedactingFilter(logging.Filter):
    _QUERY_KEY_RE = re.compile(r"([?&](?:api_key|token|access_token)=)[^&\s'\"]+", re.IGNORECASE)
    _BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9._\-]+", re.IGNORECASE)

    def _redact(self, text: str) -> str:
        text = self._QUERY_KEY_RE.sub(r"\1[REDACTED]", text)
        text = self._BEARER_RE.sub(r"\1[REDACTED]", text)
        for secret in (TMDB_API_KEY, TMDB_READ_ACCESS_TOKEN, ADMIN_TOKEN):
            if secret and len(secret) >= 8 and secret in text:
                text = text.replace(secret, "[REDACTED]")
        return text

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            rendered = record.getMessage()
            record.msg = self._redact(rendered)
            record.args = None
        except Exception:
            if isinstance(record.msg, str):
                record.msg = self._redact(record.msg)
        if record.exc_text:
            record.exc_text = self._redact(record.exc_text)
        return True


class _RedactingFormatter(logging.Formatter):
    def __init__(self, fmt: str, redactor: _SecretRedactingFilter):
        super().__init__(fmt)
        self._redactor = redactor

    def format(self, record: logging.LogRecord) -> str:
        return self._redactor._redact(super().format(record))


_redactor = _SecretRedactingFilter()
logging.getLogger().addFilter(_redactor)
for _h in logging.getLogger().handlers:
    _h.addFilter(_redactor)
    _h.setFormatter(_RedactingFormatter("%(asctime)s %(levelname)s %(message)s", _redactor))
# Prevent httpx/httpcore from logging full upstream URLs (which may contain query params)
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)


def _tmdb_configured() -> bool:
    return bool(TMDB_READ_ACCESS_TOKEN or TMDB_API_KEY)


def verify_admin_token(request: Request) -> None:
    """Require Bearer/X-Admin-Token on sensitive POST routes when ADMIN_TOKEN is configured."""
    if not ADMIN_TOKEN:
        return
    auth_header = request.headers.get("authorization", "").strip()
    token = ""
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    if not token:
        token = request.headers.get("x-admin-token", "").strip()
    if not token or not hmac.compare_digest(token.encode("utf-8"), ADMIN_TOKEN.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Unauthorized: valid admin token required.")
CACHE_TTL = int(os.getenv("CACHE_TTL", "900"))          # 15 minutes fresh (API-safe)
STALE_TTL = int(os.getenv("STALE_TTL", "86400"))        # 24 hours stale fallback
GENRE_CACHE_TTL = 86400                                  # 24 hours
MAX_CACHE_SIZE = int(os.getenv("MAX_CACHE_SIZE", "1500"))
AUTO_SYNC_ENABLED = os.getenv("AUTO_SYNC_ENABLED", "true").strip().lower() in ("1", "true", "yes", "on")
AUTO_SYNC_INTERVAL = max(300, int(os.getenv("AUTO_SYNC_INTERVAL", "1800")))  # Default 30 minutes
MANUAL_SYNC_COOLDOWN = max(30, int(os.getenv("MANUAL_SYNC_COOLDOWN", "120")))
PROVIDER_PROBE_INTERVAL = max(300, int(os.getenv("PROVIDER_PROBE_INTERVAL", "1200")))  # Default 20 minutes
PROVIDER_PROBE_COOLDOWN = max(20, int(os.getenv("PROVIDER_PROBE_COOLDOWN", "60")))
RATE_LIMIT_PER_MIN = max(30, int(os.getenv("RATE_LIMIT_PER_MIN", "180")))  # Per real visitor IP

# Curated multi-tier provider registry (verified live routes + rotating backups auto-probed)
PROVIDERS: list[dict] = [
    {
        "id": "vidlink",
        "name": "VidLink Pro",
        "tag": "Multi-Audio • Fast",
        "tier": "core",
        "multi_audio": True,
        "probe_url": "https://vidlink.pro/movie/550?primaryColor=f59e0b",
        "movie": lambda tid, iid: f"https://vidlink.pro/movie/{tid}?primaryColor=f59e0b",
        "tv": lambda tid, iid, s, e: f"https://vidlink.pro/tv/{tid}/{s}/{e}?primaryColor=f59e0b",
    },
    {
        "id": "vidfast",
        "name": "VidFast",
        "tag": "Fast • Multi-Server",
        "tier": "core",
        "multi_audio": True,
        "probe_url": "https://vidfast.vc/movie/550",
        "movie": lambda tid, iid: f"https://vidfast.vc/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidfast.vc/tv/{tid}/{s}/{e}",
    },
    {
        "id": "vidnest",
        "name": "VidNest",
        "tag": "Movies • TV • Anime",
        "tier": "core",
        "multi_audio": True,
        "probe_url": "https://vidnest.fun/movie/550",
        "movie": lambda tid, iid: f"https://vidnest.fun/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidnest.fun/tv/{tid}/{s}/{e}",
    },
    {
        "id": "vidrock",
        "name": "VidRock",
        "tag": "HD • Smooth Stream",
        "tier": "core",
        "multi_audio": False,
        "probe_url": "https://vidrock.net/movie/550",
        "movie": lambda tid, iid: f"https://vidrock.net/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidrock.net/tv/{tid}/{s}/{e}",
    },
    {
        "id": "vidprime",
        "name": "VidPrime",
        "tag": "Clean HD",
        "tier": "core",
        "multi_audio": True,
        "probe_url": "https://vidprime.top/movie/550",
        "movie": lambda tid, iid: f"https://vidprime.top/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidprime.top/tv/{tid}/{s}/{e}",
    },
    {
        "id": "autoembed",
        "name": "AutoEmbed",
        "tag": "HD Backup",
        "tier": "extras",
        "multi_audio": False,
        "probe_url": "https://autoembed.me/movie/tmdb/550",
        "movie": lambda tid, iid: f"https://autoembed.me/movie/tmdb/{tid}",
        "tv": lambda tid, iid, s, e: f"https://autoembed.me/tv/tmdb/{tid}-{s}-{e}",
    },
    {
        "id": "vidsrc_su",
        "name": "VidSrc.su",
        "tag": "Multi-Audio • HD",
        "tier": "core",
        "multi_audio": True,
        "probe_url": "https://vidsrc.su/embed/movie/550",
        "movie": lambda tid, iid: f"https://vidsrc.su/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidsrc.su/embed/tv/{tid}/{s}/{e}",
    },
    {
        "id": "nontongo",
        "name": "NontonGo",
        "tag": "Asian • Multi-Sub",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://www.nontongo.win/embed/movie/550",
        "movie": lambda tid, iid: f"https://www.nontongo.win/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://www.nontongo.win/embed/tv/{tid}/{s}/{e}",
    },
    {
        "id": "viduki",
        "name": "Viduki #1",
        "tag": "Multi-Source (Server A)",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://www.viduki.net/1/movie/550?id=550",
        "movie": lambda tid, iid: f"https://www.viduki.net/1/movie/{tid}?id={tid}",
        "tv": lambda tid, iid, s, e: f"https://www.viduki.net/1/tv/{tid}/{s}/{e}",
    },
    {
        "id": "viduki_2",
        "name": "Viduki #2",
        "tag": "Multi-Source (Server B)",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://www.viduki.net/2/movie/550?id=550",
        "movie": lambda tid, iid: f"https://www.viduki.net/2/movie/{tid}?id={tid}",
        "tv": lambda tid, iid, s, e: f"https://www.viduki.net/2/tv/{tid}/{s}/{e}",
    },
    {
        "id": "viduki_3",
        "name": "Viduki #3",
        "tag": "Multi-Source (Server C)",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://www.viduki.net/3/movie/550?id=550",
        "movie": lambda tid, iid: f"https://www.viduki.net/3/movie/{tid}?id={tid}",
        "tv": lambda tid, iid, s, e: f"https://www.viduki.net/3/tv/{tid}/{s}/{e}",
    },
    {
        "id": "viduki_4",
        "name": "Viduki #4",
        "tag": "Multi-Source (Server D)",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://www.viduki.net/4/movie/550?id=550",
        "movie": lambda tid, iid: f"https://www.viduki.net/4/movie/{tid}?id={tid}",
        "tv": lambda tid, iid, s, e: f"https://www.viduki.net/4/tv/{tid}/{s}/{e}",
    },
    {
        "id": "cinemaos",
        "name": "CinemaOS",
        "tag": "Multi-Server • Movies",
        "tier": "core",
        "multi_audio": True,
        "movies_only": True,
        "probe_url": "https://cinemaos.live/player/550",
        "movie": lambda tid, iid: f"https://cinemaos.live/player/{tid}",
        "tv": lambda tid, iid, s, e: f"https://cinemaos.live/player/{tid}",
    },
    {
        "id": "letsembed",
        "name": "LetsEmbed",
        "tag": "Multi-Lang • HD",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://letsembed.cc/embed/movie/?id=550",
        "movie": lambda tid, iid: f"https://letsembed.cc/embed/movie/?id={tid}",
        "tv": lambda tid, iid, s, e: f"https://letsembed.cc/embed/tv/?id={tid}&s={s}&e={e}",
    },
    {
        "id": "vidcore",
        "name": "VidCore",
        "tag": "Hidden HD Player",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://vidcore.io/movie/550",
        "movie": lambda tid, iid: f"https://vidcore.io/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidcore.io/tv/{tid}/{s}/{e}",
    },
    {
        "id": "cinesrc",
        "name": "CineSrc",
        "tag": "Multi-Server • Movies",
        "tier": "extras",
        "multi_audio": True,
        "movies_only": True,
        "probe_url": "https://cinesrc.st/embed/movie/550",
        "movie": lambda tid, iid: f"https://cinesrc.st/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://cinesrc.st/embed/movie/{tid}",
    },
    {
        "id": "2embed_cc",
        "name": "2Embed.cc",
        "tag": "Classic Mirror",
        "tier": "extras",
        "multi_audio": False,
        "probe_url": "https://www.2embed.cc/embed/tt0137523",
        "movie": lambda tid, iid: f"https://www.2embed.cc/embed/{iid}",
        "tv": lambda tid, iid, s, e: f"https://www.2embed.cc/embedtv/{iid}&s={s}&e={e}",
    },
    {
        "id": "2embed_stream",
        "name": "2Embed Stream",
        "tag": "Mirror • HD",
        "tier": "extras",
        "multi_audio": False,
        "probe_url": "https://2embed.stream/embed/movie/550",
        "movie": lambda tid, iid: f"https://2embed.stream/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://2embed.stream/embed/tv/{tid}/{s}/{e}",
    },
    {
        "id": "vidplus",
        "name": "VidPlus",
        "tag": "HD • Browser Player",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://player.vidplus.to/embed/movie/550",
        "movie": lambda tid, iid: f"https://player.vidplus.to/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://player.vidplus.to/embed/tv/{tid}/{s}/{e}",
    },
    {
        "id": "multiembed",
        "name": "MultiEmbed",
        "tag": "Auto-Switch",
        "tier": "extras",
        "multi_audio": True,
        "probe_url": "https://multiembed.mov/?video_id=550&tmdb=1",
        "movie": lambda tid, iid: f"https://multiembed.mov/?video_id={tid}&tmdb=1",
        "tv": lambda tid, iid, s, e: f"https://multiembed.mov/?video_id={tid}&tmdb=1&s={s}&e={e}",
    },
    {
        "id": "vidsrc_cc",
        "name": "VidSrc.cc v2",
        "tag": "Multi-Audio • Mirror",
        "tier": "mirror",
        "multi_audio": True,
        "probe_url": "https://vidsrc.cc/v2/embed/movie/550",
        "movie": lambda tid, iid: f"https://vidsrc.cc/v2/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidsrc.cc/v2/embed/tv/{tid}/{s}/{e}",
    },
    {
        "id": "videasy",
        "name": "Videasy",
        "tag": "Multi-Audio • Mirror",
        "tier": "mirror",
        "multi_audio": True,
        "probe_url": "https://player.videasy.net/movie/550",
        "movie": lambda tid, iid: f"https://player.videasy.net/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://player.videasy.net/tv/{tid}/{s}/{e}",
    },
    {
        "id": "vidsrc_to",
        "name": "VidSrc.to",
        "tag": "HD • Subtitles",
        "tier": "mirror",
        "multi_audio": True,
        "probe_url": "https://vidsrc.to/embed/movie/550",
        "movie": lambda tid, iid: f"https://vidsrc.to/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidsrc.to/embed/tv/{tid}/{s}/{e}",
    },
    {
        "id": "vidsrc_xyz",
        "name": "VidSrc.xyz",
        "tag": "Backup • HD",
        "tier": "mirror",
        "multi_audio": False,
        "probe_url": "https://vidsrc.xyz/embed/movie/550",
        "movie": lambda tid, iid: f"https://vidsrc.xyz/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://vidsrc.xyz/embed/tv/{tid}/{s}/{e}",
    },
    {
        "id": "embed_su",
        "name": "Embed.su",
        "tag": "Multi-Audio",
        "tier": "mirror",
        "multi_audio": True,
        "probe_url": "https://embed.su/embed/movie/550",
        "movie": lambda tid, iid: f"https://embed.su/embed/movie/{tid}",
        "tv": lambda tid, iid, s, e: f"https://embed.su/embed/tv/{tid}/{s}/{e}",
    },
]

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]

LANG_MAP = {
    "hindi": "hi",
    "english": "en",
    "tamil": "ta",
    "telugu": "te",
    "malayalam": "ml",
    "kannada": "kn",
    "korean": "ko",
    "japanese": "ja",
    "spanish": "es",
    "french": "fr",
    "bengali": "bn",
    "punjabi": "pa",
    "marathi": "mr",
    "gujarati": "gu",
    "urdu": "ur",
    "bhojpuri": "bho",
}

LANG_GROUP_MAP = {
    "south": "ta|te|ml|kn",
    "regional": "bn|pa|mr|gu|ur",
}

LANG_NAMES = {v: k.title() for k, v in LANG_MAP.items()}
LANG_NAMES.update({
    "zh": "Chinese",
    "de": "German",
    "it": "Italian",
    "pt": "Portuguese",
    "ru": "Russian",
    "tr": "Turkish",
    "th": "Thai",
    "id": "Indonesian",
})

ALLOWED_SORT_MOVIE = {
    "popularity.desc",
    "popularity.asc",
    "vote_average.desc",
    "primary_release_date.desc",
    "revenue.desc",
}
ALLOWED_SORT_TV = {
    "popularity.desc",
    "popularity.asc",
    "vote_average.desc",
    "first_air_date.desc",
}

# Bounded OrderedDict cache: key -> (stored_at, ttl, data)
_CACHE: OrderedDict[str, tuple[float, float, dict]] = OrderedDict()
_CLIENT: Optional[httpx.AsyncClient] = None
_RELEASES_CACHE: tuple[float, float, dict] = (0.0, 0.0, {})
_SYNC_TASK: Optional[asyncio.Task] = None
_PROBE_TASK: Optional[asyncio.Task] = None
_SYNC_LOCK = asyncio.Lock()
_PROBE_LOCK = asyncio.Lock()


def _load_provider_health() -> dict:
    default = {"checked_at": None, "results": {}}
    if not PROVIDER_HEALTH_FILE.exists():
        return default
    try:
        data = json.loads(PROVIDER_HEALTH_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("results"), dict):
            return data
    except Exception:
        pass
    return default


_PROVIDER_HEALTH: dict = _load_provider_health()


def _load_lang_index() -> dict:
    if not LANG_INDEX_FILE.exists():
        return {}
    try:
        data = json.loads(LANG_INDEX_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


_LANG_INDEX: dict[str, dict] = _load_lang_index()


def _save_lang_index() -> None:
    try:
        # Keep bounded (latest 1500 titles)
        if len(_LANG_INDEX) > 1500:
            keys = list(_LANG_INDEX.keys())[-1500:]
            trimmed = {k: _LANG_INDEX[k] for k in keys}
            _LANG_INDEX.clear()
            _LANG_INDEX.update(trimmed)
        LANG_INDEX_FILE.write_text(json.dumps(_LANG_INDEX, ensure_ascii=False), encoding="utf-8")
    except Exception as exc:
        logger.warning("Failed to persist lang_index.json: %s", exc)


_MAJOR_AUDIO_CODES = ("hi", "en", "ta", "te", "ml", "kn", "ko", "ja", "es", "fr")


def _record_lang_index(media_type: str, tmdb_id: int, raw: dict) -> dict:
    # STRICTLY real spoken/original audio languages — NEVER TMDB text translations!
    orig = raw.get("original_language") or ""
    orig_name = LANG_NAMES.get(orig, orig.upper() if orig else "")
    spoken = raw.get("spoken_languages") or []

    langs: list[str] = []
    if orig_name and orig_name not in langs:
        langs.append(orig_name)
    for sp in spoken:
        code = sp.get("iso_639_1")
        if not code or code in ("xx", "zxx"):
            continue
        name = LANG_NAMES.get(code) or sp.get("english_name") or sp.get("name")
        if name and name not in langs:
            langs.append(name)

    has_hindi = orig == "hi" or any(sp.get("iso_639_1") == "hi" for sp in spoken)
    entry = {
        "languages": langs[:4],
        "has_hindi": has_hindi,
        "updated_at": int(time.time()),
    }
    _LANG_INDEX[f"{media_type}:{tmdb_id}"] = entry
    return entry


async def _warm_lang_index_for_items(items: list[tuple[str, int]]) -> None:
    now = time.time()
    to_fetch = []
    for mtype, tid in items:
        if not tid or mtype not in ("movie", "tv"):
            continue
        existing = _LANG_INDEX.get(f"{mtype}:{tid}")
        if existing and (now - int(existing.get("updated_at") or 0)) < 86400 * 3:
            continue
        to_fetch.append((mtype, tid))
    if not to_fetch:
        return

    sem = asyncio.Semaphore(6)

    async def _one(mtype: str, tid: int):
        async with sem:
            try:
                raw = await tmdb_get(f"/{mtype}/{tid}", ttl=86400)
                _record_lang_index(mtype, tid, raw)
            except Exception:
                pass

    await asyncio.gather(*(_one(m, t) for m, t in to_fetch[:25]))
    _save_lang_index()


def _save_provider_health() -> None:
    try:
        PROVIDER_HEALTH_FILE.write_text(
            json.dumps(_PROVIDER_HEALTH, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    except Exception as exc:
        logger.warning("Failed to persist provider_health.json: %s", exc)


async def _probe_single(client: httpx.AsyncClient, prov: dict) -> tuple[str, dict]:
    pid = prov["id"]
    url = prov["probe_url"]
    t0 = time.perf_counter()
    try:
        res = await client.get(url, follow_redirects=True)
        ms = int((time.perf_counter() - t0) * 1000)
        code = res.status_code
        if 200 <= code < 400:
            status = "live"
        elif code in (403, 429, 503):
            # Bot-shield / Cloudflare challenge — often still loads cleanly inside browsers
            status = "protected"
        else:
            status = "offline"
        return pid, {
            "status": status,
            "http_code": code,
            "latency_ms": ms,
            "final_host": urlparse(str(res.url)).netloc,
        }
    except Exception as exc:
        ms = int((time.perf_counter() - t0) * 1000)
        return pid, {
            "status": "offline",
            "http_code": 0,
            "latency_ms": ms,
            "error": type(exc).__name__,
        }


async def _run_provider_probe() -> dict:
    async with _PROBE_LOCK:
        results: dict[str, dict] = {}
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(4.5, connect=3.0),
                headers={"User-Agent": "Mozilla/5.0 (compatible; StreamHubHealthProbe/1.0)"},
            ) as probe_client:
                pairs = await asyncio.gather(*(_probe_single(probe_client, p) for p in PROVIDERS))
                for pid, info in pairs:
                    results[pid] = info
        except Exception as exc:
            logger.warning("Provider health probe error: %s", exc)
            return _PROVIDER_HEALTH

        now = int(time.time())
        _PROVIDER_HEALTH["checked_at"] = now
        _PROVIDER_HEALTH["results"] = results
        _save_provider_health()

        live_count = sum(1 for r in results.values() if r["status"] == "live")
        prot_count = sum(1 for r in results.values() if r["status"] == "protected")
        off_count = sum(1 for r in results.values() if r["status"] == "offline")
        logger.info("Provider probe complete: %s live, %s protected, %s offline", live_count, prot_count, off_count)
        return _PROVIDER_HEALTH


async def _provider_probe_loop() -> None:
    await asyncio.sleep(0.5)
    while True:
        try:
            await asyncio.gather(
                _run_provider_probe(),
                anime_api.run_anime_provider_probe(),
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.exception("Unexpected provider probe error: %s", exc)
        await asyncio.sleep(PROVIDER_PROBE_INTERVAL)


def _today_str() -> str:
    return time.strftime("%Y-%m-%d", time.gmtime())


def _load_sync_state() -> dict:
    default = {
        "enabled": AUTO_SYNC_ENABLED,
        "interval_seconds": AUTO_SYNC_INTERVAL,
        "status": "idle",
        "last_sync_at": None,
        "next_sync_at": None,
        "sync_count": 0,
        "new_titles_last_sync": 0,
        "new_titles_today": 0,
        "today_date": _today_str(),
        "tracked_ids": [],
        "latest_additions": [],
        "last_error": None,
    }
    if not SYNC_STATE_FILE.exists():
        return default
    try:
        data = json.loads(SYNC_STATE_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            default.update(data)
            default["enabled"] = AUTO_SYNC_ENABLED
            default["interval_seconds"] = AUTO_SYNC_INTERVAL
    except Exception:
        pass
    return default


_SYNC_STATE: dict = _load_sync_state()


def _save_sync_state() -> None:
    try:
        SYNC_STATE_FILE.write_text(
            json.dumps(_SYNC_STATE, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    except Exception as exc:
        logger.warning("Failed to persist sync_state.json: %s", exc)


async def _run_auto_sync(force_refresh: bool = False) -> dict:
    if not TMDB_API_KEY:
        _SYNC_STATE["status"] = "error"
        _SYNC_STATE["last_error"] = "TMDB_API_KEY missing"
        return _SYNC_STATE

    async with _SYNC_LOCK:
        _SYNC_STATE["status"] = "syncing"
        _SYNC_STATE["last_error"] = None
        today = _today_str()
        if _SYNC_STATE.get("today_date") != today:
            _SYNC_STATE["today_date"] = today
            _SYNC_STATE["new_titles_today"] = 0

        if force_refresh:
            # Clear fresh TTLs only for discovery/trending feeds so we pull fresh TMDB data
            stale_keys = [
                k for k in _CACHE.keys()
                if k.startswith(("/trending", "/movie/", "/tv/on_the_air", "/tv/airing_today", "/discover/"))
            ]
            for k in stale_keys:
                ts, _, data = _CACHE[k]
                _CACHE[k] = (0.0, 0.0, data)  # mark stale (keeps fallback intact!)

        feeds: list[tuple[str, dict, str]] = [
            ("/trending/all/week", {"page": 1}, "movie"),
            ("/trending/movie/week", {"page": 1}, "movie"),
            ("/trending/tv/week", {"page": 1}, "tv"),
            ("/movie/now_playing", {"page": 1}, "movie"),
            ("/movie/upcoming", {"page": 1}, "movie"),
            ("/tv/on_the_air", {"page": 1}, "tv"),
            ("/discover/movie", {
                "page": 1,
                "sort_by": "primary_release_date.desc",
                "primary_release_date.lte": today,
                "vote_count.gte": 1,
                "include_adult": "false",
            }, "movie"),
            ("/discover/tv", {
                "page": 1,
                "sort_by": "first_air_date.desc",
                "first_air_date.lte": today,
                "vote_count.gte": 1,
                "include_adult": "false",
            }, "tv"),
            ("/discover/movie", {
                "page": 1,
                "with_original_language": "hi",
                "sort_by": "primary_release_date.desc",
                "primary_release_date.lte": today,
                "include_adult": "false",
            }, "movie"),
            ("/discover/movie", {
                "page": 1,
                "with_original_language": "en",
                "sort_by": "popularity.desc",
                "include_adult": "false",
            }, "movie"),
            ("/discover/movie", {
                "page": 1,
                "with_original_language": "ta",
                "sort_by": "popularity.desc",
                "include_adult": "false",
            }, "movie"),
            ("/discover/movie", {
                "page": 1,
                "with_original_language": "te",
                "sort_by": "popularity.desc",
                "include_adult": "false",
            }, "movie"),
            ("/discover/movie", {
                "page": 1,
                "with_original_language": "ko",
                "sort_by": "popularity.desc",
                "include_adult": "false",
            }, "movie"),
            ("/discover/movie", {
                "page": 1,
                "with_original_language": "ml",
                "sort_by": "primary_release_date.desc",
                "primary_release_date.lte": today,
                "vote_count.gte": 1,
                "include_adult": "false",
            }, "movie"),
            ("/discover/movie", {
                "page": 1,
                "with_original_language": "kn",
                "sort_by": "primary_release_date.desc",
                "primary_release_date.lte": today,
                "vote_count.gte": 1,
                "include_adult": "false",
            }, "movie"),
            ("/discover/movie", {
                "page": 1,
                "with_original_language": "ja",
                "sort_by": "popularity.desc",
                "include_adult": "false",
            }, "movie"),
            ("/movie/top_rated", {"page": 1}, "movie"),
            ("/tv/top_rated", {"page": 1}, "tv"),
        ]

        releases = load_hindi_releases()
        try:
            genre_by_id = (await get_genre_maps())["by_id"]
        except HTTPException:
            genre_by_id = {}

        seen_set = set(_SYNC_STATE.get("tracked_ids") or [])
        is_first_sync = len(seen_set) == 0
        newly_discovered: list[dict] = []
        errors = 0

        for path, params, fallback_type in feeds:
            try:
                data = await tmdb_get(path, params, ttl=min(CACHE_TTL, AUTO_SYNC_INTERVAL))
                for raw_item in data.get("results") or []:
                    if not raw_item.get("poster_path"):
                        continue
                    mtype = raw_item.get("media_type") or fallback_type
                    if mtype not in ("movie", "tv"):
                        continue
                    uid = f"{mtype}:{raw_item.get('id')}"
                    if uid not in seen_set:
                        seen_set.add(uid)
                        if not is_first_sync:
                            newly_discovered.append(
                                normalize_media(raw_item, mtype, releases, genre_by_id)
                            )
            except Exception as exc:
                errors += 1
                logger.warning("Auto-sync feed %s failed: %s", path, exc)

        now = int(time.time())
        # Keep tracked_ids bounded to prevent JSON bloat (latest 2000)
        tracked_list = list(seen_set)
        if len(tracked_list) > 2000:
            tracked_list = tracked_list[-2000:]

        _SYNC_STATE["tracked_ids"] = tracked_list
        _SYNC_STATE["last_sync_at"] = now
        _SYNC_STATE["next_sync_at"] = now + AUTO_SYNC_INTERVAL if AUTO_SYNC_ENABLED else None
        _SYNC_STATE["sync_count"] = int(_SYNC_STATE.get("sync_count") or 0) + 1
        _SYNC_STATE["new_titles_last_sync"] = len(newly_discovered)
        _SYNC_STATE["new_titles_today"] = int(_SYNC_STATE.get("new_titles_today") or 0) + len(newly_discovered)

        if newly_discovered:
            existing = list(_SYNC_STATE.get("latest_additions") or [])
            merged_map: dict[str, dict] = {}
            for entry in newly_discovered + existing:
                key = f"{entry.get('media_type')}:{entry.get('id')}"
                if key not in merged_map:
                    merged_map[key] = {
                        "id": entry.get("id"),
                        "media_type": entry.get("media_type"),
                        "title": entry.get("title"),
                        "year": entry.get("year"),
                        "release_date": entry.get("release_date"),
                        "primary_genre": entry.get("primary_genre"),
                        "discovered_at": now,
                    }
            _SYNC_STATE["latest_additions"] = list(merged_map.values())[:25]
            # Auto-expire discovery caches (keeps stale fallback intact!) so UI serves new movies immediately
            for k in list(_CACHE.keys()):
                if k.startswith(("/trending", "/movie/", "/tv/on_the_air", "/tv/airing_today", "/discover/")):
                    _ts, _ttl, cdata = _CACHE[k]
                    _CACHE[k] = (0.0, 0.0, cdata)

        if errors == len(feeds):
            _SYNC_STATE["status"] = "error"
            _SYNC_STATE["last_error"] = "All upstream feeds failed during sync"
        else:
            _SYNC_STATE["status"] = "healthy"
            if errors > 0:
                _SYNC_STATE["last_error"] = f"{errors} feed(s) skipped due to upstream error"

        _save_sync_state()
        # Warm real spoken language index for trending/latest items so cards show true languages
        warm_targets = []
        for entry in list(seen_set)[:40]:
            if ":" in entry:
                mt, tid_s = entry.split(":", 1)
                if tid_s.isdigit():
                    warm_targets.append((mt, int(tid_s)))
        if warm_targets:
            try:
                await _warm_lang_index_for_items(warm_targets)
            except Exception as exc:
                logger.warning("Language index warm-up skipped: %s", exc)
        # Also auto-warm Anime trending & airing feeds hands-free
        try:
            await asyncio.gather(
                anime_api.anime_catalog(category="trending", genre="", q="", page=1),
                anime_api.anime_catalog(category="airing", genre="", q="", page=1),
                return_exceptions=True,
            )
        except Exception as exc:
            logger.warning("Anime auto-warm skipped: %s", exc)
        logger.info(
            "Auto-sync #%s complete: %s tracked, %s new, %s errors",
            _SYNC_STATE["sync_count"],
            len(tracked_list),
            len(newly_discovered),
            errors,
        )
        return _SYNC_STATE


async def _auto_sync_loop() -> None:
    # Run initial warm-up sync quickly after startup
    await asyncio.sleep(1.0)
    while True:
        try:
            await _run_auto_sync(force_refresh=False)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.exception("Unexpected auto-sync error: %s", exc)
        await asyncio.sleep(AUTO_SYNC_INTERVAL)


def get_client() -> httpx.AsyncClient:
    global _CLIENT
    if _CLIENT is None or _CLIENT.is_closed:
        headers = {"Accept": "application/json"}
        if TMDB_READ_ACCESS_TOKEN:
            headers["Authorization"] = f"Bearer {TMDB_READ_ACCESS_TOKEN}"
        _CLIENT = httpx.AsyncClient(
            timeout=httpx.Timeout(10.0, connect=5.0),
            limits=httpx.Limits(max_connections=30, max_keepalive_connections=15),
            headers=headers,
        )
    return _CLIENT


_SYNC_TASK: Optional[asyncio.Task] = None
_PROBE_TASK: Optional[asyncio.Task] = None
_FRIBB_TASK: Optional[asyncio.Task] = None
_TVMAZE_CACHE: OrderedDict[str, tuple[float, dict]] = OrderedDict()
_TVMAZE_TTL = 6 * 3600  # 6 hours cache so cross-check adds zero lag

EPISODE_GROUP_TYPE_LABELS = {
    1: "Original air date",
    2: "Absolute",
    3: "DVD",
    4: "Digital",
    5: "Story arc",
    6: "Production",
    7: "TV",
}

MOVIE_TO_TV_GENRE_SLUG = {
    "science-fiction": "sci-fi-and-fantasy",
    "fantasy": "sci-fi-and-fantasy",
    "action": "action-and-adventure",
    "adventure": "action-and-adventure",
    "war": "war-and-politics",
    "history": "drama",
    "horror": "mystery",
    "thriller": "mystery",
}

TV_TO_MOVIE_GENRE_SLUG = {
    "sci-fi-and-fantasy": "science-fiction",
    "action-and-adventure": "action",
    "war-and-politics": "war",
}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _SYNC_TASK, _PROBE_TASK, _FRIBB_TASK, _CLIENT
    if not _tmdb_configured():
        logger.warning("No TMDB credential configured! Set TMDB_READ_ACCESS_TOKEN (recommended) or TMDB_API_KEY in backend/.env.")
    get_client()
    _PROBE_TASK = asyncio.create_task(_provider_probe_loop())
    logger.info("Provider health-probe worker enabled (every %ss)", PROVIDER_PROBE_INTERVAL)
    _FRIBB_TASK = asyncio.create_task(anime_api.refresh_fribb_map_loop())
    if AUTO_SYNC_ENABLED and _tmdb_configured():
        _SYNC_TASK = asyncio.create_task(_auto_sync_loop())
        logger.info("Auto-sync worker enabled (every %ss)", AUTO_SYNC_INTERVAL)
    try:
        yield
    finally:
        for task in (_SYNC_TASK, _PROBE_TASK, _FRIBB_TASK):
            if task is not None:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass
        _SYNC_TASK = None
        _PROBE_TASK = None
        _FRIBB_TASK = None
        if _CLIENT is not None and not _CLIENT.is_closed:
            await _CLIENT.aclose()
            _CLIENT = None
        await anime_api.close_anime_client()


DOCS_ENABLED = os.getenv("DOCS_ENABLED", "false").strip().lower() in ("1", "true", "yes", "on")

app = FastAPI(
    title="StreamHub Free Multi-Server API",
    version="2.1.0",
    lifespan=lifespan,
    docs_url="/docs" if DOCS_ENABLED else None,
    redoc_url="/redoc" if DOCS_ENABLED else None,
    openapi_url="/openapi.json" if DOCS_ENABLED else None,
)

# Lightweight per-IP sliding window rate limiter + CDN Cache-Control headers
_RATE_BUCKETS: dict[str, tuple[float, int]] = {}
_TMDB_INFLIGHT: dict[str, asyncio.Future] = {}


def _extract_client_ip(request: Request) -> Optional[str]:
    cf_ip = request.headers.get("cf-connecting-ip", "").strip()
    if cf_ip:
        return cf_ip
    xff = request.headers.get("x-forwarded-for", "").strip()
    if xff:
        first = xff.split(",", 1)[0].strip()
        if first and first not in ("127.0.0.1", "::1", "localhost"):
            return first
    host = request.client.host if request.client else ""
    if host and host not in ("127.0.0.1", "::1", "localhost"):
        return host
    return None


def _cache_control_for(path: str) -> Optional[str]:
    if path in ("/api/genres", "/api/anime/genres"):
        return "public, s-maxage=86400, stale-while-revalidate=86400"
    if "/episode-group/" in path:
        return "public, s-maxage=3600, stale-while-revalidate=86400"
    if path in ("/api/sync/status", "/api/providers/health", "/api/anime/providers/health"):
        return "public, s-maxage=60, stale-while-revalidate=300"
    if path.startswith("/api/streams/"):
        return "public, s-maxage=120, stale-while-revalidate=600"
    if path == "/api/health":
        return "no-store"
    if path.startswith("/api/"):
        return "public, s-maxage=300, stale-while-revalidate=1800"
    return None


@app.middleware("http")
async def traffic_guard_and_cache_headers(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api/") and path != "/api/health":
        ip = _extract_client_ip(request)
        if ip:
            now = time.time()
            # Keep memory bounded even during distributed scans
            if len(_RATE_BUCKETS) > 5000:
                stale_ips = [k for k, (ts, _) in _RATE_BUCKETS.items() if now - ts > 60]
                for k in stale_ips:
                    _RATE_BUCKETS.pop(k, None)
            win_start, count = _RATE_BUCKETS.get(ip, (now, 0))
            if now - win_start >= 60:
                win_start, count = now, 0
            count += 1
            _RATE_BUCKETS[ip] = (win_start, count)
            if count > RATE_LIMIT_PER_MIN:
                retry_after = max(1, int(60 - (now - win_start)))
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please slow down briefly."},
                    headers={"Retry-After": str(retry_after)},
                )

    response = await call_next(request)
    response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    response.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("X-XSS-Protection", "0")
    if request.method == "GET" and response.status_code == 200 and "cache-control" not in response.headers:
        cc = _cache_control_for(path)
        if cc:
            response.headers["Cache-Control"] = cc
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials="*" not in ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)
anime_api.set_admin_verifier(verify_admin_token)
app.include_router(anime_api.router)


def _cache_get(key: str, allow_stale: bool = False) -> Optional[dict]:
    entry = _CACHE.get(key)
    if not entry:
        return None
    stored_at, ttl, data = entry
    age = time.time() - stored_at
    if age < ttl:
        _CACHE.move_to_end(key)
        return data
    if allow_stale and age < STALE_TTL:
        return data
    return None


def _cache_set(key: str, data: dict, ttl: float = CACHE_TTL) -> None:
    now = time.time()
    # Prune expired entries first if near capacity
    if len(_CACHE) >= MAX_CACHE_SIZE:
        expired = [k for k, (ts, t, _) in _CACHE.items() if (now - ts) > STALE_TTL]
        for k in expired:
            _CACHE.pop(k, None)
    while len(_CACHE) >= MAX_CACHE_SIZE:
        _CACHE.popitem(last=False)
    _CACHE[key] = (now, ttl, data)
    _CACHE.move_to_end(key)


def load_hindi_releases() -> dict:
    global _RELEASES_CACHE
    if not RELEASES_FILE.exists():
        return {}
    try:
        mtime = RELEASES_FILE.stat().st_mtime
        cached_at, cached_mtime, cached_data = _RELEASES_CACHE
        if cached_mtime == mtime and (time.time() - cached_at) < 30:
            return cached_data
        data = json.loads(RELEASES_FILE.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            data = {}
        _RELEASES_CACHE = (time.time(), mtime, data)
        return data
    except Exception as exc:
        logger.warning("Failed to read hindi_releases.json: %s", exc)
        return {}


async def tmdb_get(path: str, params: Optional[dict] = None, ttl: float = CACHE_TTL) -> dict:
    if not _tmdb_configured():
        raise HTTPException(
            status_code=503,
            detail="Catalog credentials are not configured on the server.",
        )

    query = {} if TMDB_READ_ACCESS_TOKEN else {"api_key": TMDB_API_KEY}
    if params:
        for k, v in params.items():
            if v is not None and v != "":
                query[k] = v

    cache_key = f"{path}?{sorted((k, str(v)) for k, v in query.items() if k != 'api_key')}"
    fresh = _cache_get(cache_key, allow_stale=False)
    if fresh is not None:
        return fresh

    # Single-flight coalescing: prevents cache stampede when many users hit the same uncached URL
    inflight = _TMDB_INFLIGHT.get(cache_key)
    if inflight is not None:
        return await asyncio.shield(inflight)

    loop = asyncio.get_running_loop()
    fut: asyncio.Future = loop.create_future()
    _TMDB_INFLIGHT[cache_key] = fut

    try:
        client = get_client()
        last_error: Optional[Exception] = None
        last_status: Optional[int] = None

        for attempt in range(2):
            try:
                res = await client.get(f"{TMDB_BASE}{path}", params=query)
                if res.status_code == 200:
                    data = res.json()
                    _cache_set(cache_key, data, ttl=ttl)
                    fut.set_result(data)
                    return data
                last_status = res.status_code
                if res.status_code in (401, 404):
                    break
                if res.status_code in (429, 500, 502, 503, 504) and attempt == 0:
                    await asyncio.sleep(0.35)
                    continue
                break
            except (httpx.TimeoutException, httpx.RequestError) as exc:
                last_error = exc
                if attempt == 0:
                    await asyncio.sleep(0.3)
                    continue

        # Serve stale cache if TMDB temporarily failed — prevents site going blank
        stale = _cache_get(cache_key, allow_stale=True)
        if stale is not None:
            logger.warning("Serving stale cache for %s after TMDB error", path)
            fut.set_result(stale)
            return stale

        if last_status is not None:
            if last_status == 404:
                err = HTTPException(status_code=404, detail="Requested title was not found on TMDB")
            else:
                err = HTTPException(status_code=last_status, detail=f"TMDB returned status {last_status}")
        elif isinstance(last_error, httpx.TimeoutException):
            err = HTTPException(status_code=504, detail="TMDB connection timed out")
        else:
            err = HTTPException(status_code=502, detail="Catalog upstream network error.")
        fut.set_exception(err)
        fut.exception()  # prevent "Future exception was never retrieved" when no other waiter exists
        raise err
    except BaseException as exc:
        if not fut.done():
            fut.set_exception(exc)
            fut.exception()
        raise
    finally:
        _TMDB_INFLIGHT.pop(cache_key, None)


async def get_genre_maps() -> dict:
    movie_data = await tmdb_get("/genre/movie/list", {"language": "en-US"}, ttl=GENRE_CACHE_TTL)
    tv_data = await tmdb_get("/genre/tv/list", {"language": "en-US"}, ttl=GENRE_CACHE_TTL)
    movie_genres = movie_data.get("genres") or []
    tv_genres = tv_data.get("genres") or []

    by_id: dict[int, str] = {}
    movie_by_slug: dict[str, int] = {}
    tv_by_slug: dict[str, int] = {}
    combined_map: dict[str, dict] = {}
    for g in movie_genres:
        gid, name = g.get("id"), g.get("name")
        if gid and name:
            by_id[gid] = name
            slug = name.lower().replace("&", "and").replace(" ", "-")
            movie_by_slug[slug] = gid
            combined_map[slug] = {"id": gid, "name": name, "slug": slug, "media_types": ["movie"]}
    for g in tv_genres:
        gid, name = g.get("id"), g.get("name")
        if gid and name:
            by_id[gid] = name
            slug = name.lower().replace("&", "and").replace(" ", "-")
            tv_by_slug[slug] = gid
            if slug in combined_map:
                if "tv" not in combined_map[slug]["media_types"]:
                    combined_map[slug]["media_types"].append("tv")
            else:
                combined_map[slug] = {"id": gid, "name": name, "slug": slug, "media_types": ["tv"]}

    return {
        "by_id": by_id,
        "movie_by_slug": movie_by_slug,
        "tv_by_slug": tv_by_slug,
        "movie": movie_genres,
        "tv": tv_genres,
        "all": sorted(combined_map.values(), key=lambda x: x["name"]),
    }


def _resolve_genre_ids(genre_data: dict, genre_val: Optional[str]) -> tuple[Optional[str], Optional[str], Optional[str]]:
    """Return (movie_genre_id, tv_genre_id, target_name) handling TMDB movie/TV ID differences."""
    if not genre_val or genre_val.strip().lower() in ("all", ""):
        return None, None, None
    g_clean = genre_val.strip().lower()
    if g_clean.isdigit():
        gid_int = int(g_clean)
        name = (genre_data.get("by_id") or {}).get(gid_int)
        m_slug = name.lower().replace("&", "and").replace(" ", "-") if name else ""
        tv_map = genre_data.get("tv_by_slug") or {}
        m_map = genre_data.get("movie_by_slug") or {}
        m_id = str(gid_int) if m_slug in m_map else (str(m_map[TV_TO_MOVIE_GENRE_SLUG[m_slug]]) if m_slug in TV_TO_MOVIE_GENRE_SLUG and TV_TO_MOVIE_GENRE_SLUG[m_slug] in m_map else None)
        tv_id = str(gid_int) if m_slug in tv_map else (str(tv_map[MOVIE_TO_TV_GENRE_SLUG[m_slug]]) if m_slug in MOVIE_TO_TV_GENRE_SLUG and MOVIE_TO_TV_GENRE_SLUG[m_slug] in tv_map else None)
        return m_id, tv_id, name

    m_map = genre_data.get("movie_by_slug") or {}
    tv_map = genre_data.get("tv_by_slug") or {}
    m_id = str(m_map[g_clean]) if g_clean in m_map else None
    tv_id = str(tv_map[g_clean]) if g_clean in tv_map else None

    if not m_id and g_clean in TV_TO_MOVIE_GENRE_SLUG:
        alt = TV_TO_MOVIE_GENRE_SLUG[g_clean]
        if alt in m_map:
            m_id = str(m_map[alt])
    if not tv_id and g_clean in MOVIE_TO_TV_GENRE_SLUG:
        alt = MOVIE_TO_TV_GENRE_SLUG[g_clean]
        if alt in tv_map:
            tv_id = str(tv_map[alt])

    if not m_id and not tv_id:
        for g in genre_data.get("all") or []:
            if g["name"].lower() == g_clean:
                return _resolve_genre_ids(genre_data, g["slug"])
        return None, None, None

    target_name = None
    if m_id and int(m_id) in (genre_data.get("by_id") or {}):
        target_name = genre_data["by_id"][int(m_id)]
    elif tv_id and int(tv_id) in (genre_data.get("by_id") or {}):
        target_name = genre_data["by_id"][int(tv_id)]
    return m_id, tv_id, target_name


def _safe_url(url: str) -> Optional[str]:
    if not isinstance(url, str):
        return None
    parsed = urlparse(url.strip())
    if parsed.scheme in ("http", "https") and parsed.netloc:
        return url.strip()
    return None


def _is_recent(release_date: str, days: int = 45) -> bool:
    if not release_date or len(release_date) < 10:
        return False
    try:
        ts = time.mktime(time.strptime(release_date[:10], "%Y-%m-%d"))
        diff_days = (time.time() - ts) / 86400
        return 0 <= diff_days <= days
    except Exception:
        return False


def normalize_media(
    item: dict,
    fallback_type: str = "movie",
    releases: Optional[dict] = None,
    genre_by_id: Optional[dict[int, str]] = None,
) -> dict:
    media_type = item.get("media_type") or fallback_type
    if media_type not in ("movie", "tv"):
        media_type = fallback_type
    tmdb_id = item.get("id")
    title = item.get("title") or item.get("name") or "Untitled"
    release_date = item.get("release_date") or item.get("first_air_date") or ""
    year = release_date[:4] if release_date else ""
    lang = item.get("original_language") or ""
    lang_name = LANG_NAMES.get(lang, lang.upper() if lang else "Other")

    rel = (releases or {}).get(str(tmdb_id)) or {}
    idx_entry = _LANG_INDEX.get(f"{media_type}:{tmdb_id}") or {}
    is_hindi_dubbed = (
        bool(rel.get("hindi_dubbed"))
        or lang == "hi"
        or bool(idx_entry.get("has_hindi"))
    )
    rating = round(float(item.get("vote_average") or 0), 1)
    vote_count = int(item.get("vote_count") or 0)

    genre_ids = item.get("genre_ids") or []
    genre_names = []
    if item.get("genres"):
        genre_names = [g.get("name") for g in item["genres"] if g.get("name")]
    elif genre_by_id and genre_ids:
        genre_names = [genre_by_id[gid] for gid in genre_ids if gid in genre_by_id]

    audio_tags = list(rel.get("audio_tags") or [])
    if not audio_tags and idx_entry.get("languages"):
        audio_tags = list(idx_entry["languages"])
    if not audio_tags:
        if lang == "hi":
            audio_tags = ["Hindi"]
        elif is_hindi_dubbed:
            audio_tags = ["Hindi", lang_name] if lang_name and lang_name != "Hindi" else ["Hindi"]
        elif lang_name and lang_name != "Other":
            audio_tags = [lang_name]
    elif is_hindi_dubbed and "Hindi" not in audio_tags and "Hindi Dub" not in audio_tags:
        audio_tags.insert(0, "Hindi")

    # Compact title-suffix style language display (e.g. "Hindi • English")
    available_languages = audio_tags[:4]
    is_dual_audio = len(available_languages) >= 2 and (
        "Hindi" in available_languages or "Hindi Dub" in available_languages
    )

    if rel.get("quality_badge"):
        quality_badge = rel["quality_badge"]
    elif _is_recent(release_date, days=60):
        quality_badge = "NEW HD"
    elif rating >= 7.8 and vote_count >= 200:
        quality_badge = "TOP RATED"
    else:
        quality_badge = "HD STREAM"

    return {
        "id": tmdb_id,
        "media_type": media_type,
        "title": title,
        "year": year,
        "release_date": release_date,
        "overview": item.get("overview") or "",
        "poster_url": f"https://image.tmdb.org/t/p/w342{item['poster_path']}" if item.get("poster_path") else None,
        "poster_hd": f"https://image.tmdb.org/t/p/w500{item['poster_path']}" if item.get("poster_path") else None,
        "backdrop_url": f"https://image.tmdb.org/t/p/w780{item['backdrop_path']}" if item.get("backdrop_path") else None,
        "backdrop_hd": f"https://image.tmdb.org/t/p/w1280{item['backdrop_path']}" if item.get("backdrop_path") else None,
        "rating": rating,
        "vote_count": vote_count,
        "original_language": lang,
        "language_name": lang_name,
        "genres": genre_names,
        "primary_genre": genre_names[0] if genre_names else ("Series" if media_type == "tv" else "Movie"),
        "hindi_dubbed": is_hindi_dubbed,
        "has_hindi": is_hindi_dubbed,
        "is_dual_audio": is_dual_audio,
        "audio_tags": audio_tags,
        "available_languages": available_languages,
        "quality_badge": quality_badge,
    }


def _resolve_lang(preferred_lang: Optional[str]) -> tuple[Optional[str], Optional[str]]:
    if not isinstance(preferred_lang, str):
        return None, None
    cleaned = preferred_lang.strip().lower()
    if not cleaned or cleaned in ("all", "default", "original"):
        return None, None
    if cleaned in LANG_MAP:
        code = LANG_MAP[cleaned]
        return LANG_NAMES.get(code, cleaned.title()), code
    if cleaned in LANG_NAMES:
        return LANG_NAMES[cleaned], cleaned
    return cleaned.title(), None


def _apply_lang_hint(provider_id: str, url: str, lang_name: Optional[str], lang_code: Optional[str]) -> tuple[str, bool]:
    # Honest audio policy: free third-party iframe APIs (vidlink, vidfast, cinemaos,
    # letsembed, etc.) do NOT expose reliable query parameters to force dubbed audio.
    # Only verified per-language URLs in hindi_releases.json (`language_servers`) set
    # lang_targeted=True. Keep URLs clean so we never mislead users with fake hints.
    return url, False


def build_servers(
    media_type: str,
    tmdb_id: int,
    imdb_id: str,
    season: int,
    episode: int,
    rel: dict,
    preferred_lang: Optional[str] = None,
) -> list[dict]:
    health_results = _PROVIDER_HEALTH.get("results") or {}
    checked_at = _PROVIDER_HEALTH.get("checked_at")
    lang_name, lang_code = _resolve_lang(preferred_lang)
    prefer_multi = bool(lang_name)
    preferred_id = rel.get("preferred_server")

    base_servers = []
    for p in PROVIDERS:
        if media_type == "tv" and p.get("movies_only"):
            continue
        pid = p["id"]
        h = health_results.get(pid) or {}
        h_status = h.get("status", "unknown")
        latency = h.get("latency_ms")
        raw_url = p["tv"](tmdb_id, imdb_id, season, episode) if media_type == "tv" else p["movie"](tmdb_id, imdb_id)
        url, lang_targeted = _apply_lang_hint(pid, raw_url, lang_name, lang_code)
        base_servers.append({
            "id": pid,
            "name": p["name"],
            "tag": f"{p['tag']} • {lang_name}" if (lang_targeted and lang_name) else p["tag"],
            "tier": p["tier"],
            "multi_audio": bool(p["multi_audio"]),
            "lang_targeted": lang_targeted,
            "lang_hint": lang_name if lang_targeted else None,
            "url": url,
            "health_status": h_status,
            "latency_ms": latency,
            "checked_at": checked_at,
        })

    # Smart ranking:
    # 1. Preferred override from hindi_releases.json
    # 2. Health status: live (0) -> protected/browser (1) -> unknown (2) -> offline (3, pushed to bottom!)
    # 3. Language-targeted providers first (when user chose a specific language!)
    # 4. Multi-audio providers next
    # 5. Tier priority: core (0) -> extras (1) -> mirror (2)
    # 6. Lowest measured latency_ms first!
    status_rank = {"live": 0, "protected": 1, "unknown": 2, "offline": 3}
    tier_rank = {"core": 0, "extras": 1, "mirror": 2}

    def sort_key(s: dict):
        is_pref = 0 if (preferred_id and s["id"] == preferred_id) else 1
        sr = status_rank.get(s["health_status"], 2)
        lt = 0 if (prefer_multi and s.get("lang_targeted")) else 1
        ma = 0 if (prefer_multi and s["multi_audio"]) else 1
        tr = tier_rank.get(s["tier"], 2)
        lat = s["latency_ms"] if isinstance(s["latency_ms"], int) and s["latency_ms"] > 0 else 99999
        return (is_pref, sr, lt, ma, tr, lat)

    base_servers.sort(key=sort_key)

    # Prepend verified per-language custom servers from hindi_releases.json first!
    custom_servers = []
    lang_map_custom = rel.get("language_servers") if isinstance(rel.get("language_servers"), dict) else {}
    lang_specific = []
    if lang_name and lang_name.lower() in lang_map_custom:
        lang_specific = lang_map_custom.get(lang_name.lower()) or []
    elif lang_code and lang_code in lang_map_custom:
        lang_specific = lang_map_custom.get(lang_code) or []

    for raw_srv in list(lang_specific) + list(rel.get("custom_servers") or []):
        if not isinstance(raw_srv, dict):
            continue
        safe = _safe_url(raw_srv.get("url", ""))
        if not safe:
            continue
        is_exact_lang = raw_srv in lang_specific
        custom_servers.append({
            "id": str(raw_srv.get("id") or f"custom_{len(custom_servers) + 1}"),
            "name": str(raw_srv.get("name") or (f"{lang_name} Verified" if is_exact_lang else "Verified HD")),
            "tag": str(raw_srv.get("tag") or (f"{lang_name} Audio" if is_exact_lang else "Verified Audio")),
            "tier": "custom",
            "multi_audio": bool(raw_srv.get("multi_audio", True)),
            "lang_targeted": is_exact_lang,
            "lang_hint": lang_name if is_exact_lang else None,
            "url": safe,
            "health_status": "live",
            "latency_ms": None,
            "checked_at": checked_at,
        })

    combined = custom_servers + base_servers
    numbered = []
    for idx, s in enumerate(combined, start=1):
        numbered.append({
            "id": s["id"],
            "label": f"Server {idx}",
            "name": f"Server {idx} — {s['name']}",
            "provider": s["name"],
            "tag": s.get("tag", "HD"),
            "tier": s.get("tier", "core"),
            "multi_audio": bool(s.get("multi_audio")),
            "lang_targeted": bool(s.get("lang_targeted")),
            "lang_hint": s.get("lang_hint"),
            "url": s["url"],
            "is_custom": idx <= len(custom_servers),
            "health_status": s.get("health_status", "unknown"),
            "latency_ms": s.get("latency_ms"),
            "checked_at": s.get("checked_at"),
        })
    return numbered


def _public_provider_health() -> dict:
    results = _PROVIDER_HEALTH.get("results") or {}
    checked_at = _PROVIDER_HEALTH.get("checked_at")
    live = sum(1 for r in results.values() if r.get("status") == "live")
    protected = sum(1 for r in results.values() if r.get("status") == "protected")
    offline = sum(1 for r in results.values() if r.get("status") == "offline")
    return {
        "checked_at": checked_at,
        "interval_seconds": PROVIDER_PROBE_INTERVAL,
        "total": len(PROVIDERS),
        "live": live,
        "protected": protected,
        "offline": offline,
        "providers": [
            {
                "id": p["id"],
                "name": p["name"],
                "tier": p["tier"],
                "multi_audio": p["multi_audio"],
                **(results.get(p["id"]) or {"status": "unknown", "latency_ms": None}),
            }
            for p in PROVIDERS
        ],
    }


@app.get("/api/providers/health")
def providers_health():
    return _public_provider_health()


@app.post("/api/providers/probe")
async def providers_probe(request: Request):
    verify_admin_token(request)
    checked_at = int(_PROVIDER_HEALTH.get("checked_at") or 0)
    elapsed = int(time.time()) - checked_at
    if checked_at and elapsed < PROVIDER_PROBE_COOLDOWN:
        return {
            "triggered": False,
            "message": f"Already checked {elapsed}s ago. Wait {PROVIDER_PROBE_COOLDOWN - elapsed}s.",
            **_public_provider_health(),
        }
    await _run_provider_probe()
    return {
        "triggered": True,
        "message": "Server health refreshed.",
        **_public_provider_health(),
    }


@app.get("/api/health")
def health(request: Request):
    # Public callers get minimal health only; full diagnostics require ADMIN_TOKEN
    is_admin = False
    if ADMIN_TOKEN:
        auth_header = request.headers.get("authorization", "").strip()
        tok = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else request.headers.get("x-admin-token", "").strip()
        is_admin = bool(tok) and hmac.compare_digest(tok.encode("utf-8"), ADMIN_TOKEN.encode("utf-8"))
    if not is_admin:
        return {"status": "ok"}

    releases = load_hindi_releases()
    auth_mode = "bearer_token" if TMDB_READ_ACCESS_TOKEN else ("api_key" if TMDB_API_KEY else "missing")
    return {
        "status": "ok",
        "version": "2.1.0",
        "tmdb_configured": _tmdb_configured(),
        "tmdb_auth_mode": auth_mode,
        "admin_auth_enabled": bool(ADMIN_TOKEN),
        "cached_entries": len(_CACHE),
        "max_cache_size": MAX_CACHE_SIZE,
        "hindi_overrides_count": len(releases),
        "auto_sync_enabled": AUTO_SYNC_ENABLED,
        "auto_sync_interval_seconds": AUTO_SYNC_INTERVAL,
        "last_sync_at": _SYNC_STATE.get("last_sync_at"),
        "sync_status": _SYNC_STATE.get("status"),
        "updated_at": int(time.time()),
    }


def _public_sync_status() -> dict:
    last_sync_at = _SYNC_STATE.get("last_sync_at")
    now = int(time.time())
    seconds_ago = max(0, now - int(last_sync_at)) if last_sync_at else None
    return {
        "enabled": AUTO_SYNC_ENABLED,
        "interval_seconds": AUTO_SYNC_INTERVAL,
        "status": _SYNC_STATE.get("status", "idle"),
        "last_sync_at": last_sync_at,
        "seconds_ago": seconds_ago,
        "next_sync_at": _SYNC_STATE.get("next_sync_at"),
        "sync_count": int(_SYNC_STATE.get("sync_count") or 0),
        "tracked_titles_count": len(_SYNC_STATE.get("tracked_ids") or []),
        "new_titles_last_sync": int(_SYNC_STATE.get("new_titles_last_sync") or 0),
        "new_titles_today": int(_SYNC_STATE.get("new_titles_today") or 0),
        "latest_additions": (_SYNC_STATE.get("latest_additions") or [])[:12],
        "last_error": _SYNC_STATE.get("last_error"),
    }


@app.get("/api/sync/status")
def sync_status():
    return _public_sync_status()


_HOME_CACHE: tuple[float, Optional[dict]] = (0.0, None)
_HOME_TTL = 300
_HOME_LOCK = asyncio.Lock()


def _slim_items(items: list[dict], limit: int = 12, keep_backdrop: bool = False) -> list[dict]:
    out = []
    for x in (items or [])[:limit]:
        if not isinstance(x, dict):
            continue
        if keep_backdrop:
            out.append(x)
        else:
            out.append({
                "id": x.get("id"),
                "media_type": x.get("media_type"),
                "title": x.get("title"),
                "year": x.get("year"),
                "rating": x.get("rating"),
                "primary_genre": x.get("primary_genre"),
                "poster_url": x.get("poster_url"),
                "language_name": x.get("language_name"),
                "original_language": x.get("original_language"),
                "hindi_dubbed": x.get("hindi_dubbed"),
                "available_languages": x.get("available_languages"),
                "audio_tags": x.get("audio_tags"),
                "overview": (x.get("overview") or "")[:180],
            })
    return out


@app.get("/api/home")
async def home_bundle():
    """Single combined payload for the Home page — replaces 19 parallel cross-origin calls."""
    global _HOME_CACHE
    stored_at, cached = _HOME_CACHE
    if cached is not None and (time.time() - stored_at) < _HOME_TTL:
        return cached

    async with _HOME_LOCK:
        stored_at, cached = _HOME_CACHE
        if cached is not None and (time.time() - stored_at) < _HOME_TTL:
            return cached

        async def _safe(coro, default):
            try:
                return await coro
            except Exception as exc:
                logger.warning("home_bundle sub-call failed: %s", exc)
                return default

        empty = {"items": [], "page": 1, "total_pages": 1, "total_results": 0}
        (
            trending,
            hindi_all,
            hindi_series,
            hindi_movies,
            south_indian_data,
            kdrama_data,
            regional_data,
            latest_data,
            series_data,
            scifi_data,
            crime_data,
            comedy_data,
            action_data,
            thriller_data,
            horror_data,
            drama_data,
            romance_data,
            fantasy_data,
            top_rated_data,
            anime_data,
        ) = await asyncio.gather(
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre=None, year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language="hindi", genre=None, year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="tv", q=None, language="hindi", genre=None, year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="movie", q=None, language="hindi", genre=None, year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language="south", genre=None, year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="tv", q=None, language="korean", genre=None, year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language="regional", genre=None, year=None, sort_by=None, page=1), empty),
            _safe(latest(media_type="all", language=None, page=1), empty),
            _safe(catalog(category="trending", media_type="tv", q=None, language=None, genre=None, year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="science-fiction", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="crime", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="comedy", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="action", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="thriller", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="horror", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="drama", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="romance", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="trending", media_type="all", q=None, language=None, genre="fantasy", year=None, sort_by=None, page=1), empty),
            _safe(catalog(category="top_rated", media_type="all", q=None, language=None, genre=None, year=None, sort_by=None, page=1), empty),
            _safe(anime_api.anime_catalog(category="trending", genre=None, format=None, year=None, q=None, page=1, per_page=12), {"items": []}),
        )

        payload = {
            "trending": _slim_items(trending.get("items"), 12, keep_backdrop=True),
            "hindi_all": _slim_items(hindi_all.get("items"), 12),
            "hindi_series": _slim_items(hindi_series.get("items"), 12),
            "hindi_movies": _slim_items(hindi_movies.get("items"), 12),
            "south_indian": _slim_items(south_indian_data.get("items"), 12),
            "kdramas": _slim_items(kdrama_data.get("items"), 12),
            "regional_hits": _slim_items(regional_data.get("items"), 12),
            "latest": _slim_items(latest_data.get("items"), 12),
            "series": _slim_items(series_data.get("items"), 12),
            "scifi": _slim_items(scifi_data.get("items"), 12),
            "crime": _slim_items(crime_data.get("items"), 12),
            "comedy": _slim_items(comedy_data.get("items"), 12),
            "action": _slim_items(action_data.get("items"), 12),
            "thriller": _slim_items(thriller_data.get("items"), 12),
            "horror": _slim_items(horror_data.get("items"), 12),
            "drama": _slim_items(drama_data.get("items"), 12),
            "korean": _slim_items(kdrama_data.get("items"), 12),
            "romance": _slim_items(romance_data.get("items"), 12),
            "fantasy": _slim_items(fantasy_data.get("items"), 12),
            "top_rated": _slim_items(top_rated_data.get("items"), 12),
            "anime": (anime_data.get("items") or [])[:12],
            "sync_status": _public_sync_status(),
            "total_results": trending.get("total_results", 0),
            "total_pages": trending.get("total_pages", 1),
        }

        if payload["trending"]:
            _HOME_CACHE = (time.time(), payload)
        elif cached is not None:
            return cached
        return payload


@app.post("/api/sync/now")
async def sync_now(request: Request):
    verify_admin_token(request)
    last_sync_at = int(_SYNC_STATE.get("last_sync_at") or 0)
    elapsed = int(time.time()) - last_sync_at
    if last_sync_at and elapsed < MANUAL_SYNC_COOLDOWN:
        return {
            "triggered": False,
            "message": f"Already synced {elapsed}s ago. Please wait {MANUAL_SYNC_COOLDOWN - elapsed}s.",
            **_public_sync_status(),
        }
    await _run_auto_sync(force_refresh=True)
    return {
        "triggered": True,
        "message": "Catalog synced with latest TMDB releases.",
        **_public_sync_status(),
    }


@app.get("/api/latest")
async def latest(
    media_type: str = Query("all"),
    language: Optional[str] = Query(None),
    page: int = Query(1, ge=1, le=50),
):
    releases = load_hindi_releases()
    try:
        genre_by_id = (await get_genre_maps())["by_id"]
    except HTTPException:
        genre_by_id = {}

    today = _today_str()
    lang_clean = (language or "").strip().lower()
    lang_code = LANG_MAP.get(lang_clean, lang_clean) if lang_clean and lang_clean != "all" else None
    type_clean = media_type.strip().lower() if media_type else "all"

    if type_clean == "movie":
        params: dict = {
            "page": page,
            "sort_by": "primary_release_date.desc",
            "primary_release_date.lte": today,
            "include_adult": "false",
        }
        if lang_code:
            params["with_original_language"] = lang_code
        else:
            params["vote_count.gte"] = 1
        data = await tmdb_get("/discover/movie", params)
        items = [normalize_media(x, "movie", releases, genre_by_id) for x in data.get("results", []) if x.get("poster_path")]
        total_pages = min(int(data.get("total_pages") or 1), 50)
        total_results = int(data.get("total_results") or len(items))
    elif type_clean == "tv":
        params = {
            "page": page,
            "sort_by": "first_air_date.desc",
            "first_air_date.lte": today,
            "include_adult": "false",
        }
        if lang_code:
            params["with_original_language"] = lang_code
        else:
            params["vote_count.gte"] = 1
        data = await tmdb_get("/discover/tv", params)
        items = [normalize_media(x, "tv", releases, genre_by_id) for x in data.get("results", []) if x.get("poster_path")]
        total_pages = min(int(data.get("total_pages") or 1), 50)
        total_results = int(data.get("total_results") or len(items))
    else:
        # Combined fresh movie + TV releases sorted by release date
        m_params: dict = {
            "page": page,
            "sort_by": "primary_release_date.desc",
            "primary_release_date.lte": today,
            "include_adult": "false",
        }
        t_params: dict = {
            "page": page,
            "sort_by": "first_air_date.desc",
            "first_air_date.lte": today,
            "include_adult": "false",
        }
        if lang_code:
            m_params["with_original_language"] = lang_code
            t_params["with_original_language"] = lang_code
        else:
            m_params["vote_count.gte"] = 1
            t_params["vote_count.gte"] = 1
            m_params["with_original_language"] = "hi|en"
            t_params["with_original_language"] = "hi|en"

        m_data, t_data = await asyncio.gather(
            tmdb_get("/discover/movie", m_params),
            tmdb_get("/discover/tv", t_params),
        )
        m_items = [normalize_media(x, "movie", releases, genre_by_id) for x in m_data.get("results", []) if x.get("poster_path")]
        t_items = [normalize_media(x, "tv", releases, genre_by_id) for x in t_data.get("results", []) if x.get("poster_path")]
        # Interleave newest Movies and TV Series so fresh series aren't buried under daily movie entries
        m_items.sort(key=lambda x: (x.get("release_date") or "", x.get("popularity") or 0), reverse=True)
        t_items.sort(key=lambda x: (x.get("release_date") or "", x.get("popularity") or 0), reverse=True)
        combined = []
        for i in range(max(len(m_items), len(t_items))):
            if i < len(m_items):
                combined.append(m_items[i])
            if i < len(t_items):
                combined.append(t_items[i])
        items = combined[:20]
        total_pages = min(max(int(m_data.get("total_pages") or 1), int(t_data.get("total_pages") or 1)), 50)
        total_results = int(m_data.get("total_results") or 0) + int(t_data.get("total_results") or 0)

    return {
        "page": page,
        "total_pages": total_pages,
        "total_results": total_results,
        "last_sync_at": _SYNC_STATE.get("last_sync_at"),
        "items": items,
    }


@app.get("/api/genres")
async def genres():
    data = await get_genre_maps()
    return {
        "movie": data["movie"],
        "tv": data["tv"],
        "all": data["all"],
    }


@app.get("/api/catalog")
async def catalog(
    category: str = Query("trending"),
    media_type: str = Query("all"),
    language: Optional[str] = Query(None),
    genre: Optional[str] = Query(None),
    year: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    page: int = Query(1, ge=1, le=500),
):
    releases = load_hindi_releases()
    try:
        genre_data = await get_genre_maps()
        genre_by_id = genre_data["by_id"]
    except HTTPException:
        genre_data = {"by_id": {}, "movie_by_slug": {}, "tv_by_slug": {}, "all": []}
        genre_by_id = {}

    lang_clean = (language or "").strip().lower()
    lang_code = None
    keyword_query = None
    if lang_clean and lang_clean != "all":
        if lang_clean in LANG_GROUP_MAP:
            lang_code = LANG_GROUP_MAP[lang_clean]
        elif lang_clean == "bhojpuri":
            # TMDB lacks an ISO 639-1 discover code for Bhojpuri — resolve via keyword/search
            keyword_query = "bhojpuri"
        else:
            lang_code = LANG_MAP.get(lang_clean, lang_clean)

    movie_genre_id, tv_genre_id, genre_target_name = _resolve_genre_ids(genre_data, genre)

    year_clean = year.strip() if year and year.strip().isdigit() and len(year.strip()) == 4 else None
    type_clean = media_type.strip().lower() if media_type else "all"
    if type_clean not in ("all", "movie", "tv"):
        type_clean = "all"

    has_filters = bool(lang_code or keyword_query or movie_genre_id or tv_genre_id or year_clean or sort_by)

    total_pages_override: Optional[int] = None
    total_results_override: Optional[int] = None

    # Special handling for Bhojpuri when no explicit search query was entered
    if keyword_query and not (q and q.strip()):
        kw_id = None
        try:
            kw_res = await tmdb_get("/search/keyword", {"query": keyword_query}, ttl=86400)
            for kw in kw_res.get("results") or []:
                if keyword_query in str(kw.get("name") or "").lower():
                    kw_id = kw.get("id")
                    break
        except HTTPException:
            kw_id = None
        if kw_id:
            p_kw: dict = {
                "page": page,
                "with_keywords": str(kw_id),
                "sort_by": sort_by if sort_by in ALLOWED_SORT_MOVIE else "popularity.desc",
                "include_adult": "false",
            }
            if movie_genre_id:
                p_kw["with_genres"] = movie_genre_id
            if year_clean:
                p_kw["primary_release_year"] = year_clean
            data = await tmdb_get("/discover/movie", p_kw)
            items = [
                normalize_media(x, "movie", releases, genre_by_id)
                for x in data.get("results", [])
                if x.get("poster_path")
            ]
            if not items and page == 1:
                q = "Bhojpuri"
                lang_code = None
            else:
                return {
                    "items": items[:20],
                    "page": page,
                    "total_pages": min(int(data.get("total_pages") or 1), 500),
                    "total_results": int(data.get("total_results") or len(items)),
                }
        else:
            q = "Bhojpuri"
            lang_code = None

    if q and q.strip():
        data = await tmdb_get("/search/multi", {"query": q.strip(), "page": page, "include_adult": "false"})
        raw_results = [
            x for x in data.get("results", [])
            if x.get("media_type") in ("movie", "tv") and x.get("poster_path")
        ]
        # Pull page 2 in parallel when user applied extra filters so results don't shrink to 0-2
        if has_filters and int(data.get("total_pages") or 1) > page:
            try:
                data2 = await tmdb_get("/search/multi", {"query": q.strip(), "page": page + 1, "include_adult": "false"})
                raw_results.extend(
                    x for x in data2.get("results", [])
                    if x.get("media_type") in ("movie", "tv") and x.get("poster_path")
                )
            except HTTPException:
                pass
        if type_clean in ("movie", "tv"):
            raw_results = [x for x in raw_results if x.get("media_type") == type_clean]
        # Deduplicate
        dedup_map = {}
        for x in raw_results:
            dedup_map[f"{x.get('media_type')}:{x.get('id')}"] = x
        items = [normalize_media(x, x.get("media_type") or "movie", releases, genre_by_id) for x in dedup_map.values()]
        if lang_code:
            if lang_code == "hi":
                items = [i for i in items if i["original_language"] == "hi" or i["hindi_dubbed"]]
            else:
                items = [i for i in items if i["original_language"] == lang_code]
        if year_clean:
            items = [i for i in items if i["year"] == year_clean]
        if genre_target_name:
            t_low = genre_target_name.lower()
            items = [i for i in items if any(t_low in g.lower() or g.lower() in t_low for g in i["genres"])]
        items = items[:20]
    elif not has_filters and category == "trending":
        endpoint = "/trending/all/week" if type_clean == "all" else f"/trending/{type_clean}/week"
        data = await tmdb_get(endpoint, {"page": page})
        fallback = type_clean if type_clean in ("movie", "tv") else "movie"
        items = [
            normalize_media(x, x.get("media_type") or fallback, releases, genre_by_id)
            for x in data.get("results", [])
            if (x.get("media_type") in ("movie", "tv") or type_clean in ("movie", "tv")) and x.get("poster_path")
        ]
    elif not has_filters and category in ("top_rated", "popular", "now_playing", "upcoming", "on_the_air"):
        if type_clean == "all" and category in ("top_rated", "popular", "now_playing", "upcoming"):
            m_ep = f"/movie/{category}"
            t_ep = "/tv/on_the_air" if category == "now_playing" else ("/tv/airing_today" if category == "upcoming" else f"/tv/{category}")
            m_data, t_data = await asyncio.gather(
                tmdb_get(m_ep, {"page": page}),
                tmdb_get(t_ep, {"page": page}),
            )
            m_items = [normalize_media(x, "movie", releases, genre_by_id) for x in m_data.get("results", []) if x.get("poster_path")]
            t_items = [normalize_media(x, "tv", releases, genre_by_id) for x in t_data.get("results", []) if x.get("poster_path")]
            combined = m_items + t_items
            if category == "top_rated":
                combined.sort(key=lambda x: (x.get("rating") or 0, x.get("vote_count") or 0), reverse=True)
            else:
                combined.sort(key=lambda x: x.get("popularity") or 0, reverse=True)
            items = combined[:20]
            data = m_data
            total_pages_override = min(max(int(m_data.get("total_pages") or 1), int(t_data.get("total_pages") or 1)), 500)
            total_results_override = int(m_data.get("total_results") or 0) + int(t_data.get("total_results") or 0)
        else:
            target_type = "tv" if type_clean == "tv" else "movie"
            endpoint_map = {
                "top_rated": f"/{target_type}/top_rated",
                "popular": f"/{target_type}/popular",
                "now_playing": "/tv/on_the_air" if target_type == "tv" else "/movie/now_playing",
                "upcoming": "/tv/airing_today" if target_type == "tv" else "/movie/upcoming",
                "on_the_air": "/tv/on_the_air",
            }
            ep = endpoint_map[category]
            data = await tmdb_get(ep, {"page": page})
            fallback = "tv" if ep.startswith("/tv") else "movie"
            items = [
                normalize_media(x, fallback, releases, genre_by_id)
                for x in data.get("results", [])
                if x.get("poster_path")
            ]
    else:
        def _build_discover_params(t_type: str) -> dict:
            allowed_sorts = ALLOWED_SORT_TV if t_type == "tv" else ALLOWED_SORT_MOVIE
            resolved_sort = sort_by if sort_by in allowed_sorts else "popularity.desc"
            if not sort_by and category == "top_rated":
                resolved_sort = "vote_average.desc"
            elif not sort_by and category in ("latest", "now_playing"):
                resolved_sort = "first_air_date.desc" if t_type == "tv" else "primary_release_date.desc"
            p: dict = {
                "page": page,
                "sort_by": resolved_sort,
                "include_adult": "false",
            }
            if resolved_sort == "vote_average.desc":
                p["vote_count.gte"] = 50 if t_type == "tv" else 100
            if resolved_sort == "primary_release_date.desc" and not year_clean:
                p["primary_release_date.lte"] = _today_str()
                p["vote_count.gte"] = 1
            elif resolved_sort == "first_air_date.desc" and not year_clean:
                p["first_air_date.lte"] = _today_str()
                p["include_null_first_air_dates"] = "false"
            if lang_code:
                p["with_original_language"] = lang_code
            gid = tv_genre_id if t_type == "tv" else movie_genre_id
            if gid:
                p["with_genres"] = gid
            if year_clean:
                p["first_air_date_year" if t_type == "tv" else "primary_release_year"] = year_clean
            return p

        if type_clean == "all":
            m_data, t_data = await asyncio.gather(
                tmdb_get("/discover/movie", _build_discover_params("movie")),
                tmdb_get("/discover/tv", _build_discover_params("tv")),
            )
            m_items = [normalize_media(x, "movie", releases, genre_by_id) for x in m_data.get("results", []) if x.get("poster_path")]
            t_items = [normalize_media(x, "tv", releases, genre_by_id) for x in t_data.get("results", []) if x.get("poster_path")]
            # Fairly interleave Movies and TV Series so TMDB's higher movie popularity scores never hide series!
            m_items.sort(key=lambda x: (x.get("rating") or 0, x.get("vote_count") or 0) if (sort_by == "vote_average.desc" or category == "top_rated") else ((x.get("release_date") or "") if (sort_by in ("primary_release_date.desc", "first_air_date.desc") or category in ("latest", "now_playing")) else (x.get("popularity") or 0)), reverse=True)
            t_items.sort(key=lambda x: (x.get("rating") or 0, x.get("vote_count") or 0) if (sort_by == "vote_average.desc" or category == "top_rated") else ((x.get("release_date") or "") if (sort_by in ("primary_release_date.desc", "first_air_date.desc") or category in ("latest", "now_playing")) else (x.get("popularity") or 0)), reverse=True)
            combined = []
            max_len = max(len(m_items), len(t_items))
            for i in range(max_len):
                if i < len(m_items):
                    combined.append(m_items[i])
                if i < len(t_items):
                    combined.append(t_items[i])
            items = combined[:20]
            data = m_data
            total_pages_override = min(max(int(m_data.get("total_pages") or 1), int(t_data.get("total_pages") or 1)), 500)
            total_results_override = int(m_data.get("total_results") or 0) + int(t_data.get("total_results") or 0)
        else:
            target_type = "tv" if type_clean == "tv" else "movie"
            data = await tmdb_get(f"/discover/{target_type}", _build_discover_params(target_type))
            items = [
                normalize_media(x, target_type, releases, genre_by_id)
                for x in data.get("results", [])
                if x.get("poster_path")
            ]

    return {
        "page": page,
        "total_pages": total_pages_override if total_pages_override is not None else min(int(data.get("total_pages") or 1), 500),
        "total_results": total_results_override if total_results_override is not None else int(data.get("total_results") or len(items)),
        "items": items,
    }


@app.get("/api/details/{media_type}/{tmdb_id}")
async def details(
    media_type: str,
    tmdb_id: int,
    include_streams: bool = Query(False),
    season: int = Query(1, ge=0),
    episode: int = Query(1, ge=1),
    preferred_lang: Optional[str] = Query(None),
):
    if media_type not in ("movie", "tv"):
        raise HTTPException(status_code=400, detail="media_type must be movie or tv")

    releases = load_hindi_releases()
    rel = releases.get(str(tmdb_id)) or {}

    append_parts = "external_ids,credits,images,videos,recommendations,watch/providers"
    if media_type == "tv":
        append_parts += ",episode_groups"

    raw = await tmdb_get(
        f"/{media_type}/{tmdb_id}",
        {
            "append_to_response": append_parts,
            "include_image_language": "en,hi,null",
        },
        ttl=900 if media_type == "tv" else CACHE_TTL,
    )
    _record_lang_index(media_type, tmdb_id, raw)
    _save_lang_index()

    try:
        genre_by_id = (await get_genre_maps())["by_id"]
    except HTTPException:
        genre_by_id = {}

    imdb_id = (raw.get("external_ids") or {}).get("imdb_id") or raw.get("imdb_id")
    lang_map_custom = rel.get("language_servers") if isinstance(rel.get("language_servers"), dict) else {}
    verified_languages: list[str] = []
    for k, srv_list in lang_map_custom.items():
        if srv_list:
            v_name, _ = _resolve_lang(k)
            if v_name and v_name not in verified_languages:
                verified_languages.append(v_name)

    spoken_list = raw.get("spoken_languages") or []
    has_hindi = (
        bool(rel.get("hindi_dubbed"))
        or raw.get("original_language") == "hi"
        or any(sp.get("iso_639_1") == "hi" for sp in spoken_list)
        or any(v.lower() == "hindi" for v in verified_languages)
    )

    # STRICTLY real spoken/original/verified audio languages (NO TMDB text translations!)
    langs: list[str] = []
    orig_code = raw.get("original_language") or ""
    orig_name = LANG_NAMES.get(orig_code, orig_code.upper() if orig_code else "")
    for tag in rel.get("audio_tags") or []:
        if tag and tag not in langs:
            langs.append(tag)
    for v_name in verified_languages:
        if v_name not in langs:
            langs.append(v_name)
    if orig_name and orig_name not in langs:
        langs.append(orig_name)
    for sp in spoken_list:
        code = sp.get("iso_639_1")
        if not code or code in ("xx", "zxx"):
            continue
        name = LANG_NAMES.get(code) or sp.get("english_name") or sp.get("name")
        if name and name not in langs:
            langs.append(name)

    credits_data = raw.get("credits") or {}
    cast = [
        {
            "id": p.get("id"),
            "name": p.get("name"),
            "character": p.get("character") or "",
            "profile_url": f"https://image.tmdb.org/t/p/w185{p['profile_path']}" if p.get("profile_path") else None,
        }
        for p in (credits_data.get("cast") or [])[:12]
        if p.get("name")
    ]

    directors = [
        p.get("name") for p in (credits_data.get("crew") or [])
        if p.get("job") == "Director" and p.get("name")
    ][:3]
    writers = [
        p.get("name") for p in (credits_data.get("crew") or [])
        if p.get("job") in ("Writer", "Screenplay", "Story") and p.get("name")
    ][:3]
    created_by = [c.get("name") for c in (raw.get("created_by") or []) if c.get("name")][:3]

    # Stills / screenshots
    backdrops = (raw.get("images") or {}).get("backdrops") or []
    stills = [
        {
            "url": f"https://image.tmdb.org/t/p/w1280{img['file_path']}",
            "thumb_url": f"https://image.tmdb.org/t/p/w500{img['file_path']}",
        }
        for img in backdrops[:6]
        if img.get("file_path")
    ]

    # YouTube trailer
    videos = (raw.get("videos") or {}).get("results") or []
    trailer_key = None
    for v in videos:
        if v.get("site") == "YouTube" and v.get("type") == "Trailer" and v.get("official"):
            trailer_key = v.get("key")
            break
    if not trailer_key:
        for v in videos:
            if v.get("site") == "YouTube" and v.get("type") in ("Trailer", "Teaser"):
                trailer_key = v.get("key")
                break

    # Runtime
    runtime_min = raw.get("runtime")
    if not runtime_min and media_type == "tv":
        ep_rt = raw.get("episode_run_time") or []
        runtime_min = ep_rt[0] if ep_rt else None

    # Recommendations
    rec_items = [
        normalize_media(x, x.get("media_type") or media_type, releases, genre_by_id)
        for x in ((raw.get("recommendations") or {}).get("results") or [])[:10]
        if x.get("poster_path")
    ]

    countries = [c.get("name") for c in (raw.get("production_countries") or []) if c.get("name")][:3]

    # Collection / Movie Parts (e.g. Dune Part 1, 2, 3 / Avengers)
    collection = None
    col_meta = raw.get("belongs_to_collection")
    if media_type == "movie" and isinstance(col_meta, dict) and col_meta.get("id"):
        try:
            col_data = await tmdb_get(f"/collection/{col_meta['id']}", ttl=86400)
            parts = [
                normalize_media(part, "movie", releases, genre_by_id)
                for part in (col_data.get("parts") or [])
                if part.get("poster_path")
            ]
            parts.sort(key=lambda x: x.get("release_date") or "9999-99-99")
            if len(parts) > 1:
                collection = {
                    "id": col_meta.get("id"),
                    "name": col_data.get("name") or col_meta.get("name") or "Movie Collection",
                    "parts": parts,
                }
        except HTTPException:
            collection = None

    # Initial episodes for active TV season (instant SSR load — zero delay!)
    initial_episodes = []
    if media_type == "tv":
        try:
            ep_data = await tv_season(tmdb_id, season, imdb_id=imdb_id)
            initial_episodes = ep_data.get("episodes") or []
        except HTTPException:
            initial_episodes = []

    episode_groups_raw = ((raw.get("episode_groups") or {}).get("results") or []) if media_type == "tv" else []
    episode_groups = [
        {
            "id": eg.get("id"),
            "name": eg.get("name") or EPISODE_GROUP_TYPE_LABELS.get(eg.get("type"), "Alternate"),
            "type": eg.get("type"),
            "type_label": EPISODE_GROUP_TYPE_LABELS.get(eg.get("type"), "Alternate"),
            "group_count": eg.get("group_count") or 0,
            "episode_count": eg.get("episode_count") or 0,
        }
        for eg in episode_groups_raw
        if eg.get("id") and (eg.get("group_count") or 0) > 1
    ]

    # Official India OTT Watch Providers (Netflix / Prime Video / JioHotstar / YouTube etc.)
    in_watch = ((raw.get("watch/providers") or {}).get("results") or {}).get("IN") or {}
    india_ott_providers: list[dict] = []
    seen_prov = set()
    for bucket, label in (("flatrate", "Stream"), ("free", "Free"), ("ads", "Free w/ Ads"), ("rent", "Rent"), ("buy", "Buy")):
        for wp in (in_watch.get(bucket) or []):
            pname = wp.get("provider_name")
            if not pname or pname in seen_prov:
                continue
            seen_prov.add(pname)
            india_ott_providers.append({
                "name": pname,
                "type": label,
                "logo_url": f"https://image.tmdb.org/t/p/w92{wp['logo_path']}" if wp.get("logo_path") else None,
            })
    india_ott = {
        "link": in_watch.get("link") or None,
        "providers": india_ott_providers[:10],
    } if india_ott_providers else None

    audio_badge = None
    if raw.get("original_language") == "hi":
        audio_badge = "HINDI"
    elif rel.get("hindi_dubbed") or any(v.lower() == "hindi" for v in verified_languages):
        audio_badge = "HINDI DUB"
    elif any(sp.get("iso_639_1") == "hi" for sp in spoken_list):
        audio_badge = "HINDI AUDIO"

    base = normalize_media(raw, media_type, releases, genre_by_id)
    base.update({
        "imdb_id": imdb_id,
        "has_hindi": has_hindi,
        "audio_badge": audio_badge,
        "verified_languages": verified_languages,
        "india_ott": india_ott,
        "tagline": raw.get("tagline") or "",
        "status": raw.get("status") or "",
        "runtime": runtime_min,
        "number_of_seasons": raw.get("number_of_seasons"),
        "number_of_episodes": raw.get("number_of_episodes"),
        "languages": langs,
        "cast": cast,
        "directors": directors or created_by,
        "writers": list(dict.fromkeys(writers)),
        "countries": countries,
        "stills": stills,
        "trailer_key": trailer_key,
        "recommendations": rec_items,
        "collection": collection,
        "initial_episodes": initial_episodes,
        "episode_groups": episode_groups,
        "seasons": sorted(
            [
                {
                    "season_number": s.get("season_number"),
                    "name": "Specials" if s.get("season_number") == 0 else (s.get("name") or f"Season {s.get('season_number')}"),
                    "episode_count": s.get("episode_count"),
                    "air_date": s.get("air_date") or "",
                    "poster_url": f"https://image.tmdb.org/t/p/w185{s['poster_path']}" if s.get("poster_path") else None,
                }
                for s in (raw.get("seasons") or [])
                if (s.get("episode_count") or 0) > 0 and (s.get("season_number") is not None)
            ],
            key=lambda x: (1 if x["season_number"] == 0 else 0, x["season_number"]),
        ),
    })

    if include_streams:
        base["servers"] = build_servers(
            media_type,
            tmdb_id,
            imdb_id or str(tmdb_id),
            season,
            episode,
            rel,
            preferred_lang=preferred_lang,
        )

    return base


async def _tvmaze_episodes_by_imdb(imdb_id: str) -> Optional[list[dict]]:
    """Fast cached TVmaze cross-check for missing episodes/specials (2.5s timeout, 6h TTL)."""
    if not imdb_id or not imdb_id.startswith("tt"):
        return None
    cached = _TVMAZE_CACHE.get(imdb_id)
    if cached and (time.time() - cached[0]) < _TVMAZE_TTL:
        return cached[1].get("episodes")
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(2.5, connect=1.5)) as client:
            look = await client.get(f"https://api.tvmaze.com/lookup/shows?imdb={imdb_id}", follow_redirects=True)
            if look.status_code != 200:
                return None
            show_id = (look.json() or {}).get("id")
            if not show_id:
                return None
            eps_res = await client.get(f"https://api.tvmaze.com/shows/{show_id}/episodes?specials=1")
            if eps_res.status_code != 200:
                return None
            eps = eps_res.json()
            if isinstance(eps, list):
                while len(_TVMAZE_CACHE) >= 200:
                    _TVMAZE_CACHE.popitem(last=False)
                _TVMAZE_CACHE[imdb_id] = (time.time(), {"episodes": eps})
                return eps
    except Exception:
        return None
    return None


@app.get("/api/tv/{tmdb_id}/season/{season_number}")
async def tv_season(tmdb_id: int, season_number: int, imdb_id: Optional[str] = Query(None)):
    if season_number < 0:
        raise HTTPException(status_code=400, detail="season_number must be >= 0")
    raw = await tmdb_get(f"/tv/{tmdb_id}/season/{season_number}", ttl=900)
    episodes_map: dict[int, dict] = {}
    for ep in (raw.get("episodes") or []):
        num = ep.get("episode_number")
        if not num:
            continue
        episodes_map[int(num)] = {
            "episode_number": int(num),
            "name": ep.get("name") or f"Episode {num}",
            "overview": ep.get("overview") or "",
            "air_date": ep.get("air_date") or "",
            "runtime": ep.get("runtime"),
            "still_url": f"https://image.tmdb.org/t/p/w300{ep['still_path']}" if ep.get("still_path") else None,
            "rating": round(float(ep.get("vote_average") or 0), 1),
        }

    # Lightweight TVmaze cross-check only when IMDb ID is available & TMDB looks sparse
    if imdb_id and (len(episodes_map) == 0 or any(e["name"].startswith("Episode ") for e in episodes_map.values())):
        mz_eps = await _tvmaze_episodes_by_imdb(imdb_id)
        if mz_eps:
            for mz in mz_eps:
                mz_season = mz.get("season")
                mz_num = mz.get("number")
                # TVmaze marks specials as type == "insignificant_special" / "significant_special" with number == None
                if season_number == 0 and mz.get("type") in ("significant_special", "insignificant_special"):
                    continue
                if mz_season != season_number or not mz_num:
                    continue
                idx_num = int(mz_num)
                existing = episodes_map.get(idx_num)
                mz_name = mz.get("name") or f"Episode {idx_num}"
                mz_img = ((mz.get("image") or {}).get("medium")) or ((mz.get("image") or {}).get("original"))
                mz_summary = (mz.get("summary") or "").replace("<p>", "").replace("</p>", "").replace("<br />", " ").strip()
                if not existing:
                    episodes_map[idx_num] = {
                        "episode_number": idx_num,
                        "name": mz_name,
                        "overview": mz_summary,
                        "air_date": mz.get("airdate") or "",
                        "runtime": mz.get("runtime"),
                        "still_url": mz_img,
                        "rating": round(float(((mz.get("rating") or {}).get("average")) or 0), 1),
                    }
                elif existing["name"].startswith("Episode ") and not mz_name.startswith("Episode "):
                    existing["name"] = mz_name
                    if not existing["overview"] and mz_summary:
                        existing["overview"] = mz_summary
                    if not existing["still_url"] and mz_img:
                        existing["still_url"] = mz_img

    episodes = [episodes_map[k] for k in sorted(episodes_map.keys())]
    return {
        "tmdb_id": tmdb_id,
        "season_number": season_number,
        "name": raw.get("name") or ("Specials" if season_number == 0 else f"Season {season_number}"),
        "overview": raw.get("overview") or "",
        "episodes": episodes,
    }


@app.get("/api/tv/{tmdb_id}/episode-group/{group_id}")
async def tv_episode_group(tmdb_id: int, group_id: str):
    raw = await tmdb_get(f"/tv/episode_group/{group_id}", ttl=3600)
    groups = []
    raw_groups = sorted(raw.get("groups") or [], key=lambda g: g.get("order") or 0)
    for idx, grp in enumerate(raw_groups, start=1):
        eps = []
        for e_idx, ep in enumerate(sorted(grp.get("episodes") or [], key=lambda x: x.get("order") or 0), start=1):
            eps.append({
                "episode_number": e_idx,
                "target_season": ep.get("season_number") if ep.get("season_number") is not None else 1,
                "target_episode": ep.get("episode_number") or e_idx,
                "name": ep.get("name") or f"Episode {e_idx}",
                "overview": ep.get("overview") or "",
                "air_date": ep.get("air_date") or "",
                "runtime": ep.get("runtime"),
                "still_url": f"https://image.tmdb.org/t/p/w300{ep['still_path']}" if ep.get("still_path") else None,
                "rating": round(float(ep.get("vote_average") or 0), 1),
            })
        if eps:
            groups.append({
                "group_number": idx,
                "name": grp.get("name") or f"Part {idx}",
                "episode_count": len(eps),
                "episodes": eps,
            })
    return {
        "tmdb_id": tmdb_id,
        "group_id": group_id,
        "name": raw.get("name") or "Alternate Order",
        "type_label": EPISODE_GROUP_TYPE_LABELS.get(raw.get("type"), "Alternate"),
        "groups": groups,
    }


@app.get("/api/streams/{media_type}/{tmdb_id}")
async def streams(
    media_type: str,
    tmdb_id: int,
    season: int = Query(1, ge=0),
    episode: int = Query(1, ge=1),
    preferred_lang: Optional[str] = Query(None),
):
    releases = load_hindi_releases()
    rel = releases.get(str(tmdb_id)) or {}

    info = await details(
        media_type,
        tmdb_id,
        include_streams=False,
        season=season,
        episode=episode,
        preferred_lang=preferred_lang,
    )
    imdb_id = info.get("imdb_id") or str(tmdb_id)
    servers = build_servers(
        media_type,
        tmdb_id,
        imdb_id,
        season,
        episode,
        rel,
        preferred_lang=preferred_lang,
    )

    return {
        "tmdb_id": tmdb_id,
        "imdb_id": info.get("imdb_id"),
        "hindi_dubbed": info.get("hindi_dubbed", False),
        "available_languages": info.get("languages", []),
        "selected_language": preferred_lang,
        "servers": servers,
    }
