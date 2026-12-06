#!/usr/bin/env bash
# Pushes only the given scripts and, with -r, asks main.js to restart them: `push.sh [-r] <script>...`.
set -euo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
cd "$HERE/.."
RESTART=()
[ "${1:-}" = "-r" ] && { shift; RESTART=("$@"); }
# A script with a syntax error would stop running in the game without a word: nothing is pushed then.
for file in "$@"; do case "$file" in *.js) node --check "$file" || { echo "not pushed: $file has a syntax error" >&2; exit 1; } ;; esac; done
for file in "$@"; do "$HERE/bb.sh" push "$file" "$file" | jq -r --arg f "$file" 'select(.status != "ok") | $f + ": " + (.error | tostring)'; done
[ ${#RESTART[@]} -eq 0 ] && exit 0
LIST="$(printf '%s\n' "${RESTART[@]}" | grep -v '^lib/' | jq -R . | jq -sc .)"
"$HERE/bb.sh" rpc pushFile "$(jq -n --arg c "$LIST" '{filename:"data/restart.txt",content:$c,server:"home"}')" | jq -r '"restart request: " + .status'
