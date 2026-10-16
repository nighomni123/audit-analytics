#!/bin/bash
# Stop the local workbench server recorded by start.sh (port 8788 by default).
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${AUDIT_DB:-$ROOT/engagements/local/audit.db}"
RUNDIR="$(dirname "$DB")"
PIDFILE="$RUNDIR/server.pid"

if [ ! -f "$PIDFILE" ]; then
  echo "not running (no pidfile)"
  exit 0
fi
PID=$(cat "$PIDFILE" 2>/dev/null || true)
if [ -n "${PID:-}" ] && kill -0 "$PID" 2>/dev/null; then
  kill "$PID" 2>/dev/null || true
  for _ in $(seq 1 20); do
    kill -0 "$PID" 2>/dev/null || break
    sleep 0.25
  done
  kill -9 "$PID" 2>/dev/null || true
fi
rm -f "$PIDFILE"
echo "stopped"
