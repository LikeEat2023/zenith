#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${1:-8080}"
exec env ZENITH_PORT="$PORT" python3 "$DIR/tools/studio_server.py"

