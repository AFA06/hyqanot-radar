#!/usr/bin/env bash
# Starts the FastAPI backend (port 8000) and the frontend in backend mode (port 5173).
# Ctrl+C stops both.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"

cd "$ROOT/backend"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install -q -r requirements.txt
fi
[ -f .env ] || cp .env.example .env
.venv/bin/uvicorn main:app --port 8000 &
BACKEND=$!
trap 'kill $BACKEND 2>/dev/null' EXIT

cd "$ROOT/frontend"
[ -d node_modules ] || npm ci
echo "Open http://localhost:5173  (backend: http://localhost:8000/health)"
VITE_DATA_MODE=api VITE_API_BASE_URL=http://localhost:8000 npx vite --port 5173 --strictPort
