#!/bin/bash
# Start the local workbench (127.0.0.1:8788) if not already running, then open browser.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${AUDIT_DB:-$ROOT/engagements/local/audit.db}"
PORT="${PORT:-8788}"
URL="http://127.0.0.1:$PORT"
PY="$ROOT/.venv/bin/python"
RUNDIR="$(dirname "$DB")"
LOG="$RUNDIR/server.log"
PIDFILE="$RUNDIR/server.pid"
mkdir -p "$RUNDIR" "$ROOT/engagements/local"

alive() { curl -fsS -m 2 "$URL/api/health" >/dev/null 2>&1; }

if alive; then
  echo "running: $URL"
  command -v open >/dev/null 2>&1 && open "$URL"
  exit 0
fi

if [ ! -x "$PY" ]; then
  echo "error: venv missing; run scripts/setup.sh first" >&2
  exit 1
fi

if [ ! -f "$DB" ]; then
  echo "note: engagement database not found at $DB; creating empty engagement may be needed" >&2
fi

nohup "$PY" "$ROOT/run.py" serve --db "$DB" --port "$PORT" >>"$LOG" 2>&1 &
echo $! > "$PIDFILE"

for _ in $(seq 1 60); do
  alive && break
  sleep 0.5
done

if ! alive; then
  echo "error: server did not come up; see $LOG" >&2
  cat "$LOG" 2>/dev/null || true
  exit 1
fi

echo "started: $URL"
command -v open >/dev/null 2>&1 && open "$URL"
