#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
PYTHON_BIN="$BACKEND_DIR/.venv/bin/python"

if [[ ! -x "$PYTHON_BIN" ]]; then
  PYTHON_BIN="python3"
fi

# Clean up any stale listeners on ports 3000 or 8000
for PORT in 8000 3000; do
  PIDS="$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null || true)"
  if [[ -n "$PIDS" ]]; then
    echo "Stopping existing process on port $PORT ($PIDS)..."
    kill $PIDS 2>/dev/null || true
    sleep 1
  fi
done

cleanup() {
  echo ""
  echo "Stopping StreamHub servers..."
  kill "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting FastAPI backend on http://127.0.0.1:8000 ..."
(cd "$BACKEND_DIR" && exec "$PYTHON_BIN" -m uvicorn main:app --host 127.0.0.1 --port 8000 --no-server-header) &
BACKEND_PID=$!

# Wait briefly for backend health before serving SSR pages
for _ in $(seq 1 20); do
  if curl -sf http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

# Auto-build Next.js production bundle if missing (never accidentally run slow dev mode)
if [[ ! -f "$FRONTEND_DIR/.next/BUILD_ID" ]]; then
  echo "Production build missing — running 'npm run build'..."
  (cd "$FRONTEND_DIR" && npm run build)
fi

echo "Starting Next.js production server on http://localhost:3000 ..."
(cd "$FRONTEND_DIR" && exec npm run start -- -p 3000) &
FRONTEND_PID=$!

echo ""
echo "StreamHub is LIVE (Production Mode)!"
echo "  Frontend: http://localhost:3000"
echo "  Backend : http://127.0.0.1:8000/api/health"
echo "Press Ctrl+C to stop both servers."
wait
