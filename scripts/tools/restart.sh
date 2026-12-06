#!/usr/bin/env bash
# Pushes all scripts and asks the running main.js to restart the given ones, e.g. `restart.sh manager.js`.
set -euo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
"$HERE/push-all.sh" | grep -v ': ok$' || true
LIST="$(printf '%s\n' "$@" | jq -R . | jq -sc .)"
"$HERE/bb.sh" rpc pushFile "$(jq -n --arg c "$LIST" '{filename:"data/restart.txt",content:$c,server:"home"}')" | jq -r '"restart request: " + .status'
