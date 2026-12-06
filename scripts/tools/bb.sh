#!/usr/bin/env bash
# Thin client for the bridge's control endpoint.
#   bb.sh status | rpc <method> [json-params] | push <local-file> <game-file> | get <game-file>
set -euo pipefail
BRIDGE_DIR="$(dirname "$(readlink -f "$0")")/../../bridge"
URL="http://127.0.0.1:${BB_HTTP_PORT:-12526}"
TOKEN="$(cat "$BRIDGE_DIR/.token")"

call() { curl -sS -H "x-bridge-token: $TOKEN" "$@"; }
rpc() { jq -n --arg m "$1" --argjson p "${2:-null}" '{method:$m} + (if $p == null then {} else {params:$p} end)' | call -X POST --data-binary @- "$URL/rpc"; }

case "${1:-}" in
  status) call "$URL/status" ;;
  rpc) rpc "$2" "${3:-null}" ;;
  push) rpc pushFile "$(jq -n --rawfile c "$2" --arg f "$3" '{filename:$f,content:$c,server:"home"}')" ;;
  get) rpc getFile "$(jq -n --arg f "$2" '{filename:$f,server:"home"}')" ;;
  *) echo "usage: bb.sh status | rpc <method> [json] | push <local> <game> | get <game>" >&2; exit 2 ;;
esac
