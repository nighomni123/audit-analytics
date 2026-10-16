#!/bin/bash
# One-shot install: python (uv) + node deps + frontend build.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v uv >/dev/null 2>&1; then
  echo "error: uv not found on PATH" >&2
  echo "       install: curl -LsSf https://astral.sh/uv/install.sh | sh" >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "error: npm not found; install Node 22.12+" >&2
  exit 1
fi

uv sync --frozen --all-extras --group dev
npm --prefix frontend ci
npm --prefix frontend run typecheck
npm --prefix frontend run build
echo
echo "setup complete."
echo "start: make start   (or scripts/start.sh)"
