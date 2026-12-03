#!/usr/bin/env bash
# Start AgentCanva backend + frontend together from the project root.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT/backend"
FRONTEND_DIR="$ROOT/frontend"
BACKEND_PORT="${ACANVA_PORT:-6080}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
BACKEND_URL="http://127.0.0.1:${BACKEND_PORT}"
FRONTEND_URL="http://127.0.0.1:${FRONTEND_PORT}"
LOG_DIR="${TMPDIR:-/tmp}/agentcanva-dev"
mkdir -p "$LOG_DIR"

BACKEND_PID=""
FRONTEND_PID=""
STARTED_BACKEND=0
STARTED_FRONTEND=0

cleanup() {
  local code=$?
  if [[ "$STARTED_FRONTEND" -eq 1 && -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    echo "Stopping frontend (pid $FRONTEND_PID)..."
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  if [[ "$STARTED_BACKEND" -eq 1 && -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "Stopping backend (pid $BACKEND_PID)..."
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  exit "$code"
}
trap cleanup EXIT INT TERM

port_open() {
  local port="$1"
  (echo >/dev/tcp/127.0.0.1/"$port") >/dev/null 2>&1
}

wait_for_url() {
  local url="$1"
  local label="$2"
  local attempts="${3:-60}"
  local i
  for ((i = 1; i <= attempts; i++)); do
    if curl -sf -o /dev/null "$url"; then
      echo "✓ $label is up: $url"
      return 0
    fi
    sleep 0.5
  done
  echo "✗ Timed out waiting for $label at $url" >&2
  return 1
}

echo "==> AgentCanva local start"
echo "    Backend:  $BACKEND_URL"
echo "    Frontend: $FRONTEND_URL (proxies /api → backend)"
echo

# --- Backend -----------------------------------------------------------------
if port_open "$BACKEND_PORT"; then
  echo "Backend already listening on :$BACKEND_PORT — reusing it."
else
  if [[ ! -d "$BACKEND_DIR/.venv" ]]; then
    echo "No backend/.venv found. Create it first:" >&2
    echo "  cd backend && uv venv .venv --python 3.12 && source .venv/bin/activate && uv pip install -e ." >&2
    exit 1
  fi
  # shellcheck disable=SC1091
  source "$BACKEND_DIR/.venv/bin/activate"
  if ! command -v acanva >/dev/null 2>&1; then
    echo "acanva not found in backend/.venv. Install with: cd backend && source .venv/bin/activate && uv pip install -e ." >&2
    exit 1
  fi
  echo "Starting backend: acanva serve --sqlite"
  (
    cd "$BACKEND_DIR"
    # shellcheck disable=SC1091
    source .venv/bin/activate
    exec acanva serve --sqlite
  ) >"$LOG_DIR/backend.log" 2>&1 &
  BACKEND_PID=$!
  STARTED_BACKEND=1
fi

wait_for_url "$BACKEND_URL/api/templates/" "backend API" 90

# --- Frontend ----------------------------------------------------------------
if port_open "$FRONTEND_PORT"; then
  echo "Frontend already listening on :$FRONTEND_PORT — reusing it."
else
  if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
    echo "Installing frontend dependencies..."
    (cd "$FRONTEND_DIR" && npm install)
  fi
  echo "Starting frontend: npm run dev (port $FRONTEND_PORT)"
  (
    cd "$FRONTEND_DIR"
    export BACKEND_URL="$BACKEND_URL"
    exec npm run dev -- --hostname 0.0.0.0 --port "$FRONTEND_PORT"
  ) >"$LOG_DIR/frontend.log" 2>&1 &
  FRONTEND_PID=$!
  STARTED_FRONTEND=1
fi

wait_for_url "$FRONTEND_URL/" "frontend" 90

# Smoke-check the FastAPI paths the dashboard axios client hits in next-dev
echo
echo "==> Checking dashboard API paths (FastAPI on :$BACKEND_PORT)"
for path in /api/wf/ /api/wf/paused_workflows/ /api/env-mgmt/ /api/templates/; do
  body_file="$(mktemp)"
  code="$(curl -s -o "$body_file" -w '%{http_code}' "$BACKEND_URL$path" || true)"
  head_c="$(head -c 1 "$body_file" 2>/dev/null || true)"
  if [[ "$code" == "200" && "$head_c" != "<" ]]; then
    echo "✓ GET $path → $code (JSON)"
  else
    echo "✗ GET $path → $code (expected JSON 200). See $LOG_DIR/backend.log" >&2
    head -c 120 "$body_file" >&2 || true
    echo >&2
  fi
  rm -f "$body_file"
done

echo
echo "Ready."
echo "  UI:      $FRONTEND_URL/workspace"
echo "  API:     $FRONTEND_URL/api/  (proxied → $BACKEND_URL/api/)"
echo "  Direct:  $BACKEND_URL/api/"
echo "  Logs:    $LOG_DIR/{backend,frontend}.log"
echo
echo "Press Ctrl+C to stop processes started by this script."

# Keep foreground if we started anything; otherwise exit after checks
if [[ "$STARTED_BACKEND" -eq 1 || "$STARTED_FRONTEND" -eq 1 ]]; then
  while true; do
    if [[ "$STARTED_BACKEND" -eq 1 && -n "$BACKEND_PID" ]] && ! kill -0 "$BACKEND_PID" 2>/dev/null; then
      echo "Backend exited unexpectedly. Tail of log:" >&2
      tail -n 40 "$LOG_DIR/backend.log" >&2 || true
      exit 1
    fi
    if [[ "$STARTED_FRONTEND" -eq 1 && -n "$FRONTEND_PID" ]] && ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
      echo "Frontend exited unexpectedly. Tail of log:" >&2
      tail -n 40 "$LOG_DIR/frontend.log" >&2 || true
      exit 1
    fi
    sleep 2
  done
fi
