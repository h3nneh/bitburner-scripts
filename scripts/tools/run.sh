#!/usr/bin/env bash
# Asks the running main.js to start a script once, e.g. `run.sh dev/ccdesc.js "Square Root"`.
set -euo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
LIST="$(printf '%s\n' "$@" | jq -R 'tonumber? // .' | jq -sc '[.]')"
"$HERE/bb.sh" rpc pushFile "$(jq -n --arg c "$LIST" '{filename:"data/run.txt",content:$c,server:"home"}')" | jq -r '"run request: " + .status'
