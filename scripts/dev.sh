#!/bin/bash
# Run backend (uvicorn --reload on 8788) + Vite dev (5173) together.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${AUDIT_DB:-$ROOT/engagements/local/audit.db}"
PORT="${PORT:-8788}"
PYTHON="$ROOT/.venv/bin/python"
trap 'kill 0' INT TERM EXIT
"$PYTHON" "$ROOT/run.py" serve --db "$DB" --port "$PORT" &
UV_PID=$!
npm --prefix "$ROOT/frontend" run dev &
DEV_PID=$!
wait $UV_PID $DEV_PID
