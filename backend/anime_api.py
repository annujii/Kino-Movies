import asyncio
import json
import logging
import re
import time
from collections import OrderedDict
from pathlib import Path
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException, Query, Request

logger = logging.getLogger("streamhub.anime")

ANILIST_URL = "https://graphql.anilist.co"
CACHE_TTL = 1800  # 30m cache for snappy repeat opens
STALE_TTL = 86400
MAX_CACHE = 800
ANIME_PROBE_COOLDOWN = 60
ANIME_HEALTH_FILE = Path(__file__).parent / "anime_provider_health.json"
FRIBB_MAP_FILE = Path(__file__).parent / "anime_id_map.json"
FRIBB_MAP_URL = "https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-mini.json"
FRIBB_REFRESH_TTL = 86400  # 24 hours
ANIZIP_URL = "https://api.ani.zip/mappings"

router = APIRouter(prefix="/api/anime", tags=["Anime"])

_ANIME_CACHE: OrderedDict[str, tuple[float, float, dict]] = OrderedDict()
_ANIZIP_CACHE: OrderedDict[int, tuple[float, dict]] = OrderedDict()
_FRIBB_BY_ANILIST: dict[int, dict] = {}
_ANIME_HEALTH: dict = {"checked_at": None, "results": {}}
_ANIME_LOCK = asyncio.Lock()
_ANILIST_CLIENT: Optional[httpx.AsyncClient] = None
_ANILIST_INFLIGHT: dict[str, asyncio.Future] = {}
_ADMIN_VERIFIER = None


def set_admin_verifier(fn) -> None:
    global _ADMIN_VERIFIER
    _ADMIN_VERIFIER = fn


def get_anime_client() -> httpx.AsyncClient:
    global _ANILIST_CLIENT
    if _ANILIST_CLIENT is None or _ANILIST_CLIENT.is_closed:
        _ANILIST_CLIENT = httpx.AsyncClient(
            timeout=httpx.Timeout(10.0, connect=5.0),
            limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
    return _ANILIST_CLIENT


async def close_anime_client() -> None:
    global _ANILIST_CLIENT
    if _ANILIST_CLIENT is not None and not _ANILIST_CLIENT.is_closed:
        await _ANILIST_CLIENT.aclose()
        _ANILIST_CLIENT = None

ANIME_GENRES = [
    "Action",
    "Adventure",
    "Comedy",
    "Drama",
    "Fantasy",
    "Horror",
    "Mystery",
    "Psychological",
    "Romance",
    "Sci-Fi",
    "Slice of Life",
    "Sports",
    "Supernatural",
    "Thriller",
]

# Verified anime embed providers supporting SUB & DUB via AniList / MAL IDs
ANIME_PROVIDERS: list[dict] = [
    {
        "id": "vidnest_anime",
        "name": "VidNest Anime",
        "tag": "Adaptive HD • Sub & Dub",
        "tier": "core",
        "supports_dub": True,
        "id_type": "anilist",
        "probe_url": "https://vidnest.fun/anime/113415/1/sub",
        "build": lambda aid, mid, ep, audio: f"https://vidnest.fun/anime/{aid}/{ep}/{audio}",
    },
    {
        "id": "vidlink_anime",
        "name": "VidLink Anime",
        "tag": "Fast HD • Sub & Dub",
        "tier": "core",
        "supports_dub": True,
        "id_type": "mal",
        "probe_url": "https://vidlink.pro/anime/40748/1/sub",
        "build": lambda aid, mid, ep, audio: f"https://vidlink.pro/anime/{mid}/{ep}/{audio}" if mid else None,
    },
    {
        "id": "megaplay_mal",
        "name": "MegaPlay HD",
        "tag": "Sub & Dub • HD",
        "tier": "core",
        "supports_dub": True,
        "id_type": "mal",
        "probe_url": "https://megaplay.buzz/stream/mal/40748/1/sub",
        "build": lambda aid, mid, ep, audio: f"https://megaplay.buzz/stream/mal/{mid}/{ep}/{audio}" if mid else None,
    },
    {
        "id": "megaplay_al",
        "name": "MegaPlay Alt",
        "tag": "Backup • Fast",
        "tier": "extras",
        "supports_dub": True,
        "id_type": "anilist",
        "probe_url": "https://megaplay.buzz/stream/s-2/113415/sub",
        "build": lambda aid, mid, ep, audio: f"https://megaplay.buzz/stream/s-2/{aid}/{audio}",
    },
    {
        "id": "vidplus_anime",
        "name": "VidPlus Anime",
        "tag": "Mirror • Browser",
        "tier": "mirror",
        "supports_dub": False,
        "id_type": "anilist",
        "probe_url": "https://player.vidplus.to/embed/anime/113415/1",
        "build": lambda aid, mid, ep, audio: f"https://player.vidplus.to/embed/anime/{aid}/{ep}",
    },
    {
        "id": "vidsrc_icu_anime",
        "name": "VidSrc.icu Anime",
        "tag": "Mirror • Sub/Dub",
        "tier": "mirror",
        "supports_dub": True,
        "id_type": "anilist",
        "probe_url": "https://vidsrc.icu/embed/anime/113415/1/0",
        "build": lambda aid, mid, ep, audio: f"https://vidsrc.icu/embed/anime/{aid}/{ep}/{1 if audio == 'dub' else 0}",
    },
]


def _load_health() -> None:
    global _ANIME_HEALTH
    if not ANIME_HEALTH_FILE.exists():
        return
    try:
        data = json.loads(ANIME_HEALTH_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("results"), dict):
            _ANIME_HEALTH = data
    except Exception:
        pass


_load_health()


def _load_fribb_from_disk() -> None:
    global _FRIBB_BY_ANILIST
    if not FRIBB_MAP_FILE.exists():
        return
    try:
        rows = json.loads(FRIBB_MAP_FILE.read_text(encoding="utf-8"))
        if isinstance(rows, list):
            _FRIBB_BY_ANILIST = {
                int(r["anilist_id"]): r
                for r in rows
                if isinstance(r, dict) and r.get("anilist_id")
            }
            logger.info("Loaded %d anime ID mappings from disk cache", len(_FRIBB_BY_ANILIST))
    except Exception as exc:
        logger.warning("Failed to load anime_id_map.json: %s", exc)


_load_fribb_from_disk()


async def refresh_fribb_map_loop() -> None:
    """Keep Fribb static AniList<->TMDB/TVDB/IMDb map fresh every 24h (zero per-request latency)."""
    while True:
        try:
            needs_refresh = (
                not FRIBB_MAP_FILE.exists()
                or (time.time() - FRIBB_MAP_FILE.stat().st_mtime) > FRIBB_REFRESH_TTL
                or not _FRIBB_BY_ANILIST
            )
            if needs_refresh:
                async with httpx.AsyncClient(timeout=httpx.Timeout(12.0, connect=5.0)) as client:
                    res = await client.get(FRIBB_MAP_URL)
                    if res.status_code == 200:
                        rows = res.json()
                        if isinstance(rows, list) and len(rows) > 1000:
                            FRIBB_MAP_FILE.write_text(json.dumps(rows), encoding="utf-8")
                            _FRIBB_BY_ANILIST.clear()
                            for r in rows:
                                if isinstance(r, dict) and r.get("anilist_id"):
                                    _FRIBB_BY_ANILIST[int(r["anilist_id"])] = r
                            logger.info("Refreshed Fribb anime ID map: %d entries", len(_FRIBB_BY_ANILIST))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("Fribb map refresh skipped: %s", exc)
        await asyncio.sleep(FRIBB_REFRESH_TTL)


async def fetch_anizip(anilist_id: int) -> Optional[dict]:
    """Fast cached AniZip lookup for exact episode counts, titles, thumbnails & external IDs."""
    cached = _ANIZIP_CACHE.get(anilist_id)
    if cached and (time.time() - cached[0]) < 86400:
        return cached[1]
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(3.5, connect=2.0)) as client:
            res = await client.get(f"{ANIZIP_URL}?anilist_id={anilist_id}")
            if res.status_code == 200:
                data = res.json()
                if isinstance(data, dict):
                    while len(_ANIZIP_CACHE) >= 300:
                        _ANIZIP_CACHE.popitem(last=False)
                    _ANIZIP_CACHE[anilist_id] = (time.time(), data)
                    return data
    except Exception:
        return None
    return None


def _strip_html(text: Optional[str]) -> str:
    if not text:
        return ""
    cleaned = re.sub(r"<br\s*/?>", " ", text, flags=re.IGNORECASE)
    cleaned = re.sub(r"<[^>]+>", "", cleaned)
    cleaned = cleaned.replace("`", "'").replace("&#039;", "'").replace("&quot;", '"').replace("&amp;", "&")
    return re.sub(r"\s+", " ", cleaned).strip()


def _clean_title_text(text: Optional[str]) -> str:
    if not text:
        return ""
    return (
        str(text)
        .replace("`", "'")
        .replace("’", "'")
        .replace("&#039;", "'")
        .replace("&quot;", '"')
        .replace("&amp;", "&")
        .strip()
    )


def _cache_get(key: str, allow_stale: bool = False) -> Optional[dict]:
    entry = _ANIME_CACHE.get(key)
    if not entry:
        return None
    ts, ttl, data = entry
    age = time.time() - ts
    if age < ttl:
        _ANIME_CACHE.move_to_end(key)
        return data
    if allow_stale and age < STALE_TTL:
        return data
    return None


def _cache_set(key: str, data: dict, ttl: float = CACHE_TTL) -> None:
    while len(_ANIME_CACHE) >= MAX_CACHE:
        _ANIME_CACHE.popitem(last=False)
    _ANIME_CACHE[key] = (time.time(), ttl, data)
    _ANIME_CACHE.move_to_end(key)


async def anilist_query(query: str, variables: dict, ttl: float = CACHE_TTL) -> dict:
    key = json.dumps({"q": query, "v": variables}, sort_keys=True)
    cached = _cache_get(key, allow_stale=False)
    if cached is not None:
        return cached

    inflight = _ANILIST_INFLIGHT.get(key)
    if inflight is not None:
        return await asyncio.shield(inflight)

    loop = asyncio.get_running_loop()
    fut: asyncio.Future = loop.create_future()
    _ANILIST_INFLIGHT[key] = fut

    last_status = 502
    try:
        client = get_anime_client()
        for attempt in range(3):
            res = await client.post(ANILIST_URL, json={"query": query, "variables": variables})
            if res.status_code == 200:
                payload = res.json()
                data = payload.get("data") or {}
                _cache_set(key, data, ttl=ttl)
                fut.set_result(data)
                return data
            last_status = res.status_code
            if res.status_code == 429 and attempt < 2:
                retry_after = float(res.headers.get("Retry-After") or (1.2 * (attempt + 1)))
                await asyncio.sleep(min(retry_after, 4.0))
                continue
            if res.status_code >= 500 and attempt < 1:
                await asyncio.sleep(0.5)
                continue
            break
    except asyncio.CancelledError:
        if not fut.done():
            fut.cancel()
        raise
    except Exception as exc:
        stale = _cache_get(key, allow_stale=True)
        if stale is not None:
            fut.set_result(stale)
            return stale
        err = HTTPException(status_code=502, detail="Catalog service temporarily unavailable.")
        fut.set_exception(err)
        fut.exception()
        raise err
    finally:
        if not fut.done() and not fut.cancelled():
            stale = _cache_get(key, allow_stale=True)
            if stale is not None:
                fut.set_result(stale)
            else:
                err = HTTPException(status_code=last_status, detail=f"Catalog service returned status {last_status}")
                fut.set_exception(err)
                fut.exception()
        _ANILIST_INFLIGHT.pop(key, None)

    return fut.result()


def normalize_anime(m: dict) -> dict:
    titles = m.get("title") or {}
    title = titles.get("english") or titles.get("romaji") or titles.get("native") or "Untitled Anime"
    score = m.get("averageScore")
    rating = round(float(score) / 10.0, 1) if score else 0.0
    cover = m.get("coverImage") or {}
    genres = m.get("genres") or []
    next_ep = m.get("nextAiringEpisode")

    return {
        "id": m.get("id"),
        "mal_id": m.get("idMal"),
        "title": title,
        "romaji_title": titles.get("romaji") or "",
        "native_title": titles.get("native") or "",
        "year": str(m.get("seasonYear") or "") if m.get("seasonYear") else "",
        "season": m.get("season") or "",
        "format": m.get("format") or "TV",
        "status": m.get("status") or "",
        "episodes": m.get("episodes"),
        "duration": m.get("duration"),
        "rating": rating,
        "popularity": int(m.get("popularity") or 0),
        "genres": genres,
        "primary_genre": genres[0] if genres else (m.get("format") or "Anime"),
        "overview": _strip_html(m.get("description")),
        "poster_url": cover.get("large") or cover.get("extraLarge"),
        "poster_hd": cover.get("extraLarge") or cover.get("large"),
        "banner_url": m.get("bannerImage") or cover.get("extraLarge") or cover.get("large"),
        "next_airing": {
            "episode": next_ep.get("episode"),
            "airing_at": next_ep.get("airingAt"),
            "time_until_airing": next_ep.get("timeUntilAiring"),
        } if next_ep else None,
        "is_airing": m.get("status") == "RELEASING",
    }


def build_anime_servers(anilist_id: int, mal_id: Optional[int], episode: int, audio: str = "sub") -> list[dict]:
    audio_clean = "dub" if (audio or "").lower() == "dub" else "sub"
    results = _ANIME_HEALTH.get("results") or {}
    checked_at = _ANIME_HEALTH.get("checked_at")

    built = []
    for p in ANIME_PROVIDERS:
        url = p["build"](anilist_id, mal_id, episode, audio_clean)
        if not url:
            continue
        h = results.get(p["id"]) or {}
        built.append({
            "id": p["id"],
            "name": p["name"],
            "tag": p["tag"],
            "tier": p["tier"],
            "supports_dub": p["supports_dub"],
            "audio": audio_clean,
            "url": url,
            "health_status": h.get("status", "unknown"),
            "latency_ms": h.get("latency_ms"),
            "checked_at": checked_at,
        })

    status_rank = {"live": 0, "protected": 1, "unknown": 2, "offline": 3}
    tier_rank = {"core": 0, "extras": 1, "mirror": 2}
    built.sort(key=lambda s: (
        status_rank.get(s["health_status"], 2),
        0 if (audio_clean == "dub" and s["supports_dub"]) else 1,
        tier_rank.get(s["tier"], 2),
        s["latency_ms"] if isinstance(s["latency_ms"], int) and s["latency_ms"] > 0 else 99999,
    ))

    return [
        {
            **s,
            "label": f"Server {idx}",
            "provider": s["name"],
            "full_name": f"Server {idx} — {s['name']}",
        }
        for idx, s in enumerate(built, start=1)
    ]


async def run_anime_provider_probe() -> dict:
    async with _ANIME_LOCK:
        results: dict[str, dict] = {}
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(4.5, connect=3.0),
                headers={"User-Agent": "Mozilla/5.0 (compatible; StreamHubAnimeProbe/1.0)"},
            ) as client:
                async def _check(p: dict):
                    t0 = time.perf_counter()
                    try:
                        r = await client.get(p["probe_url"], follow_redirects=True)
                        ms = int((time.perf_counter() - t0) * 1000)
                        if 200 <= r.status_code < 400:
                            st = "live"
                        elif r.status_code in (403, 429, 503):
                            st = "protected"
                        else:
                            st = "offline"
                        return p["id"], {"status": st, "http_code": r.status_code, "latency_ms": ms}
                    except Exception as exc:
                        ms = int((time.perf_counter() - t0) * 1000)
                        return p["id"], {"status": "offline", "http_code": 0, "latency_ms": ms, "error": type(exc).__name__}

                pairs = await asyncio.gather(*(_check(p) for p in ANIME_PROVIDERS))
                for pid, info in pairs:
                    results[pid] = info
        except Exception as exc:
            logger.warning("Anime probe error: %s", exc)
            return _ANIME_HEALTH

        _ANIME_HEALTH["checked_at"] = int(time.time())
        _ANIME_HEALTH["results"] = results
        try:
            ANIME_HEALTH_FILE.write_text(json.dumps(_ANIME_HEALTH, indent=2), encoding="utf-8")
        except Exception:
            pass
        live_c = sum(1 for r in results.values() if r["status"] == "live")
        logger.info("Anime probe complete: %s/%s live", live_c, len(ANIME_PROVIDERS))
        return _ANIME_HEALTH


@router.get("/genres")
def anime_genres():
    return {"genres": ANIME_GENRES}


@router.get("/providers/health")
def anime_providers_health():
    results = _ANIME_HEALTH.get("results") or {}
    return {
        "checked_at": _ANIME_HEALTH.get("checked_at"),
        "total": len(ANIME_PROVIDERS),
        "live": sum(1 for r in results.values() if r.get("status") == "live"),
        "offline": sum(1 for r in results.values() if r.get("status") == "offline"),
        "providers": [
            {
                "id": p["id"],
                "name": p["name"],
                "tier": p["tier"],
                "supports_dub": p["supports_dub"],
                **(results.get(p["id"]) or {"status": "unknown", "latency_ms": None}),
            }
            for p in ANIME_PROVIDERS
        ],
    }


@router.post("/providers/probe")
async def anime_providers_probe(request: Request):
    if _ADMIN_VERIFIER is not None:
        _ADMIN_VERIFIER(request)
    checked_at = _ANIME_HEALTH.get("checked_at")
    if checked_at:
        elapsed = int(time.time() - checked_at)
        if elapsed < ANIME_PROBE_COOLDOWN:
            return anime_providers_health()
    await run_anime_provider_probe()
    return anime_providers_health()


@router.get("/catalog")
async def anime_catalog(
    category: str = Query("trending"),
    genre: Optional[str] = Query(None),
    format: Optional[str] = Query(None),
    year: Optional[int] = Query(None),
    q: Optional[str] = Query(None),
    page: int = Query(1, ge=1, le=100),
    per_page: int = Query(20, ge=1, le=30),
):
    sort_map = {
        "trending": "TRENDING_DESC",
        "popular": "POPULARITY_DESC",
        "top_rated": "SCORE_DESC",
        "airing": "TRENDING_DESC",
        "upcoming": "POPULARITY_DESC",
        "movies": "POPULARITY_DESC",
    }
    sort_val = sort_map.get(category, "TRENDING_DESC")
    if q and q.strip():
        sort_val = "SEARCH_MATCH"

    variables: dict = {
        "page": page,
        "perPage": per_page,
        "sort": [sort_val],
        "isAdult": False,
    }
    if q and q.strip():
        variables["search"] = q.strip()
    if genre and genre.strip() and genre.strip().lower() != "all":
        variables["genre"] = genre.strip()
    if year:
        variables["seasonYear"] = int(year)

    if format and format.upper() in ("TV", "MOVIE", "OVA", "ONA", "SPECIAL"):
        variables["format"] = format.upper()
    elif category == "movies":
        variables["format"] = "MOVIE"

    if category == "airing":
        variables["status"] = "RELEASING"
    elif category == "upcoming":
        variables["status"] = "NOT_YET_RELEASED"

    gql = """
    query (
      $page: Int,
      $perPage: Int,
      $sort: [MediaSort],
      $search: String,
      $genre: String,
      $seasonYear: Int,
      $format: MediaFormat,
      $status: MediaStatus,
      $isAdult: Boolean
    ) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { total currentPage lastPage hasNextPage }
        media(
          type: ANIME,
          sort: $sort,
          search: $search,
          genre: $genre,
          seasonYear: $seasonYear,
          format: $format,
          status: $status,
          isAdult: $isAdult
        ) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          episodes
          duration
          averageScore
          popularity
          seasonYear
          season
          format
          status
          genres
          coverImage { large extraLarge }
          bannerImage
          nextAiringEpisode { episode airingAt timeUntilAiring }
        }
      }
    }
    """
    data = await anilist_query(gql, variables)
    page_obj = data.get("Page") or {}
    pinfo = page_obj.get("pageInfo") or {}
    items = [normalize_anime(m) for m in (page_obj.get("media") or [])]

    return {
        "page": int(pinfo.get("currentPage") or page),
        "total_pages": min(int(pinfo.get("lastPage") or 1), 100),
        "total_results": int(pinfo.get("total") or len(items)),
        "items": items,
    }


@router.get("/details/{anilist_id}")
async def anime_details(
    anilist_id: int,
    ep: int = Query(1, ge=1),
    audio: str = Query("sub"),
):
    gql = """
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        idMal
        title { romaji english native }
        description(asHtml: false)
        episodes
        duration
        averageScore
        popularity
        seasonYear
        season
        format
        status
        genres
        coverImage { large extraLarge }
        bannerImage
        trailer { id site }
        studios(isMain: true) { nodes { name } }
        nextAiringEpisode { episode airingAt timeUntilAiring }
        streamingEpisodes { title thumbnail }
        characters(sort: ROLE, perPage: 12) {
          edges {
            role
            node { id name { full } image { medium } }
          }
        }
        relations {
          edges {
            relationType
            node {
              id
              idMal
              type
              format
              seasonYear
              title { romaji english }
              coverImage { large }
              averageScore
              episodes
            }
          }
        }
        recommendations(sort: RATING_DESC, perPage: 10) {
          nodes {
            mediaRecommendation {
              id
              idMal
              format
              seasonYear
              episodes
              averageScore
              genres
              title { romaji english }
              coverImage { large extraLarge }
            }
          }
        }
      }
    }
    """
    data = await anilist_query(gql, {"id": anilist_id})
    m = data.get("Media")
    if not m:
        raise HTTPException(status_code=404, detail="Anime not found on AniList")

    base = normalize_anime(m)
    trailer = m.get("trailer") or {}
    trailer_key = trailer.get("id") if trailer.get("site") == "youtube" else None

    studios = [s.get("name") for s in ((m.get("studios") or {}).get("nodes") or []) if s.get("name")]

    characters = [
        {
            "id": ((edge.get("node") or {}).get("id")),
            "name": (((edge.get("node") or {}).get("name") or {}).get("full")),
            "role": edge.get("role") or "",
            "image_url": (((edge.get("node") or {}).get("image") or {}).get("medium")),
        }
        for edge in ((m.get("characters") or {}).get("edges") or [])
        if ((edge.get("node") or {}).get("name") or {}).get("full")
    ]

    # Franchise / Sequel / Prequel / Season parts
    valid_rel_types = {"PREQUEL", "SEQUEL", "SIDE_STORY", "PARENT", "ALTERNATIVE"}
    relations = []
    for edge in ((m.get("relations") or {}).get("edges") or []):
        node = edge.get("node") or {}
        if node.get("type") != "ANIME" or edge.get("relationType") not in valid_rel_types:
            continue
        t = node.get("title") or {}
        relations.append({
            "id": node.get("id"),
            "relation_type": (edge.get("relationType") or "").replace("_", " ").title(),
            "title": t.get("english") or t.get("romaji") or "Untitled",
            "format": node.get("format") or "TV",
            "year": str(node.get("seasonYear") or "") if node.get("seasonYear") else "",
            "episodes": node.get("episodes"),
            "rating": round(float(node["averageScore"]) / 10.0, 1) if node.get("averageScore") else 0.0,
            "poster_url": (node.get("coverImage") or {}).get("large"),
        })

    recommendations = []
    for node in ((m.get("recommendations") or {}).get("nodes") or []):
        rec = node.get("mediaRecommendation")
        if not rec:
            continue
        recommendations.append(normalize_anime(rec))

    # Run AniZip cross-check in parallel with batched AniList franchise graph walk (fast & 429-safe!)
    async def _fetch_rel_batch(ids: list[int]) -> dict[int, dict]:
        if not ids:
            return {}
        aliases = "\n".join(
            f"""
            m{i}: Media(id: {int(nid)}, type: ANIME) {{
              id
              idMal
              format
              seasonYear
              episodes
              averageScore
              status
              title {{ romaji english }}
              coverImage {{ large }}
              relations {{
                edges {{
                  relationType
                  node {{ id type format seasonYear episodes averageScore title {{ romaji english }} coverImage {{ large }} }}
                }}
              }}
            }}"""
            for i, nid in enumerate(ids[:12])
        )
        batch_gql = f"query {{\n{aliases}\n}}"
        try:
            d = await anilist_query(batch_gql, {}, ttl=86400 * 7)
            out: dict[int, dict] = {}
            for val in d.values():
                if isinstance(val, dict) and val.get("id"):
                    out[int(val["id"])] = val
            return out
        except HTTPException:
            return {}

    def _collect_edge_ids(node_obj: dict, rel_types: set[str]) -> list[int]:
        out: list[int] = []
        allowed_formats = {"TV", "ONA", "TV_SHORT", "MOVIE", "OVA", "SPECIAL"}
        for ed in ((node_obj.get("relations") or {}).get("edges") or []):
            n = ed.get("node") or {}
            if (
                n.get("type") == "ANIME"
                and ed.get("relationType") in rel_types
                and n.get("id")
                and (n.get("format") or "TV") in allowed_formats
            ):
                out.append(int(n["id"]))
        return out

    # Start AniZip fetch concurrently
    anizip_task = asyncio.create_task(fetch_anizip(anilist_id))

    # Breadth-first batched walk across PREQUEL/SEQUEL (captures full multi-cour chains like Attack on Titan!)
    visited: dict[int, dict] = {int(m["id"]): m}
    frontier = [
        nid for nid in _collect_edge_ids(m, {"PREQUEL", "SEQUEL"})
        if nid not in visited
    ]
    for _depth in range(8):
        if not frontier or len(visited) >= 36:
            break
        batch_ids = list(dict.fromkeys(frontier))[:12]
        fetched = await _fetch_rel_batch(batch_ids)
        if not fetched:
            break
        next_frontier: list[int] = []
        for fid, fnode in fetched.items():
            if fid not in visited:
                visited[fid] = fnode
            for nxt in _collect_edge_ids(fnode, {"PREQUEL", "SEQUEL"}):
                if nxt not in visited and nxt not in next_frontier:
                    next_frontier.append(nxt)
        frontier = next_frontier

    # Sort full franchise chronologically (year first, TV/ONA before movies/specials of same year, then AniList ID)
    fmt_rank = {"TV": 0, "ONA": 1, "TV_SHORT": 2, "MOVIE": 3, "OVA": 4, "SPECIAL": 5}
    chain_nodes = sorted(
        visited.values(),
        key=lambda cn: (
            int(cn.get("seasonYear") or 9999),
            fmt_rank.get(cn.get("format") or "TV", 6),
            int(cn.get("id") or 0),
        ),
    )

    seasons_chain: list[dict] = []
    tv_counter = 0
    movie_counter = 0
    for cn in chain_nodes:
        fmt = cn.get("format") or "TV"
        ct = cn.get("title") or {}
        if fmt in ("TV", "ONA", "TV_SHORT"):
            tv_counter += 1
            short_label = f"Season {tv_counter}"
        elif fmt == "MOVIE":
            movie_counter += 1
            short_label = f"Movie {movie_counter}" if movie_counter > 1 else "Movie"
        else:
            short_label = fmt
        seasons_chain.append({
            "id": cn.get("id"),
            "label": short_label,
            "title": ct.get("english") or ct.get("romaji") or "Untitled",
            "format": fmt,
            "year": str(cn.get("seasonYear") or "") if cn.get("seasonYear") else "",
            "episodes": cn.get("episodes"),
            "rating": round(float(cn["averageScore"]) / 10.0, 1) if cn.get("averageScore") else 0.0,
            "poster_url": (cn.get("coverImage") or {}).get("large"),
            "is_current": int(cn.get("id") or 0) == int(m.get("id") or 0),
        })

    anizip_data = await anizip_task

    # Merge episode titles & thumbnails from AniZip + AniList streamingEpisodes
    episodes_meta: dict[int, dict] = {}
    if isinstance(anizip_data, dict):
        az_eps = anizip_data.get("episodes") or {}
        if isinstance(az_eps, dict):
            for ep_key, ep_val in az_eps.items():
                if not str(ep_key).isdigit() or not isinstance(ep_val, dict):
                    continue
                ep_num = int(ep_key)
                titles_dict = ep_val.get("title") or {}
                ep_title = (
                    titles_dict.get("en")
                    or titles_dict.get("x-jat")
                    or titles_dict.get("ja")
                    or f"Episode {ep_num}"
                )
                episodes_meta[ep_num] = {
                    "episode_number": ep_num,
                    "name": str(ep_title).strip() or f"Episode {ep_num}",
                    "thumbnail": ep_val.get("image") or None,
                    "overview": (ep_val.get("overview") or "").strip(),
                }

    for se in (m.get("streamingEpisodes") or []):
        raw_title = (se.get("title") or "").strip()
        match = re.match(r"Episode\s+(\d+)\s*[-–:]?\s*(.*)", raw_title, flags=re.IGNORECASE)
        if match:
            ep_num = int(match.group(1))
            ep_name = match.group(2).strip() or f"Episode {ep_num}"
            existing = episodes_meta.get(ep_num) or {"episode_number": ep_num}
            if not existing.get("name") or existing["name"].startswith("Episode "):
                existing["name"] = ep_name
            if not existing.get("thumbnail") and se.get("thumbnail"):
                existing["thumbnail"] = se.get("thumbnail")
            episodes_meta[ep_num] = existing

    # Determine accurate episode count (never drop airing or uncounted anime down to 12 if better data exists!)
    total_eps = base.get("episodes")
    if base.get("next_airing"):
        aired_est = max(1, int(base["next_airing"]["episode"]) - 1)
        total_eps = max(int(total_eps or 0), aired_est)
    if not total_eps and isinstance(anizip_data, dict) and anizip_data.get("episodeCount"):
        total_eps = int(anizip_data["episodeCount"])
    if not total_eps and episodes_meta:
        total_eps = max(episodes_meta.keys())
    if not total_eps:
        total_eps = 12

    episodes_list = [
        {
            "episode_number": i,
            "name": _clean_title_text((episodes_meta.get(i) or {}).get("name")) or f"Episode {i}",
            "thumbnail": (episodes_meta.get(i) or {}).get("thumbnail"),
        }
        for i in range(1, int(total_eps) + 1)
    ]

    current_season_label = next(
        (s["label"] for s in seasons_chain if s["is_current"]),
        "Season 1",
    )

    # Resolve cross-platform IDs from Fribb local map / AniZip for accurate linking
    fribb_entry = _FRIBB_BY_ANILIST.get(int(anilist_id)) or {}
    az_mappings = (anizip_data.get("mappings") or {}) if isinstance(anizip_data, dict) else {}
    mapped_tmdb_id = az_mappings.get("themoviedb_id") or fribb_entry.get("themoviedb_id")
    mapped_imdb_id = az_mappings.get("imdb_id") or fribb_entry.get("imdb_id")
    mapped_tvdb_id = az_mappings.get("thetvdb_id") or fribb_entry.get("thetvdb_id")

    base.update({
        "tmdb_id": mapped_tmdb_id,
        "imdb_id": mapped_imdb_id,
        "tvdb_id": mapped_tvdb_id,
        "trailer_key": trailer_key,
        "studios": studios,
        "characters": characters,
        "relations": relations[:12],
        "seasons_chain": seasons_chain,
        "current_season_label": current_season_label,
        "episodes_list": episodes_list,
        "recommendations": recommendations[:10],
        "available_episodes": total_eps,
        "current_episode": ep,
        "audio": "dub" if audio.lower() == "dub" else "sub",
        "servers": build_anime_servers(anilist_id, base.get("mal_id"), ep, audio),
        "hindi_youtube_search": f"https://www.youtube.com/results?search_query={base['title'].replace(' ', '+')}+hindi+dub+muse+india+ani+one",
    })
    return base
