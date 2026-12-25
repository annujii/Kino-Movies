# StreamHub — Multi-Page Movies & TV Series Catalog

Modern dark-theme catalog and multi-server streaming web app built with **Next.js 14 (App Router + Tailwind CSS)** and **FastAPI**.

## Features

- **Obsidian + Violet Dark UI** inspired by modern media catalog layouts, responsive across mobile, tablet, and desktop (5-column desktop grid).
- **Complete Cataloging**: Dedicated `/`, `/movies`, `/series`, `/trending`, `/catalog`, `/language/[lang]`, and `/genre/[slug]` pages with filters for Type, Language, Genre, Year, Sort, and Keyword Search + full pagination.
- **Rich Watch & Detail Pages (`/watch/[type]/[id]`)**:
  - Blurred backdrop hero with metadata pills, IMDb link, Watchlist toggle, and Official Trailer modal.
  - Multi-server video player with Reload, Next Server, Theater mode, optional Ad Shield (sandbox) toggle, and remembered preferred server.
  - Interactive TV Season & Episode picker backed by live TMDB season data.
  - Stills & Screenshots viewer, Top Cast, Director/Writers, and "You Might Also Like" recommendations.
- **Personal Watchlist & Continue Watching (`/watchlist`)**: Auto-tracks watched movies and TV episodes in `localStorage` with zero login required.
- **Hardened FastAPI Backend**:
  - Bounded LRU+TTL cache with 24h stale-cache fallback (site stays online during brief TMDB errors).
  - Automatic retries and clean `httpx.AsyncClient` lifecycle.
  - Environment-based `TMDB_API_KEY` (`backend/.env`) and configurable `ALLOWED_ORIGINS`.

## Running Locally

### 1. Backend (FastAPI)

```bash
cd backend
cp .env.example .env   # Add your TMDB_API_KEY (already prefilled locally)
.venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Frontend (Next.js)

```bash
cd frontend
npm run dev
```

Open `http://localhost:3000`.

### Production Build

```bash
cd frontend
npm run build && npm run start
```
