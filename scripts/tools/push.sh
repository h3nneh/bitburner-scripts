#!/usr/bin/env bash
# Pushes only the given scripts and, with -r, asks main.js to restart them: `push.sh [-r] <script>...`.
set -euo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
cd "$HERE/.."
RESTART=()
[ "${1:-}" = "-r" ] && { shift; RESTART=("$@"); }
for file in "$@"; do "$HERE/bb.sh" push "$file" "$file" | jq -r --arg f "$file" 'select(.status != "ok") | $f + ": " + (.error | tostring)'; done
[ ${#RESTART[@]} -eq 0 ] && exit 0
LIST="$(printf '%s\n' "${RESTART[@]}" | grep -v '^lib/' | jq -R . | jq -sc .)"
"$HERE/bb.sh" rpc pushFile "$(jq -n --arg c "$LIST" '{filename:"data/restart.txt",content:$c,server:"home"}')" | jq -r '"restart request: " + .status'
