#!/usr/bin/env bash
# Pushes every game script (not tests, not tools) to the game's home server.
set -euo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
cd "$HERE/.."
find . -name '*.js' -not -path './node_modules/*' -not -path './tools/*' -printf '%P\n' | sort | while read -r file; do
  printf '%s: ' "$file"
  "$HERE/bb.sh" push "$file" "$file" | jq -r '.status + (if .error then " " + (.error|tostring) else "" end)'
done
