#!/usr/bin/env bash
# Prints every status file of the game as text (the same data the in-game dashboard shows).
set -euo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
"$HERE/bb.sh" rpc getAllFiles '{"server":"home"}' | jq -r --arg only "${1:-}" '
  .data[] | select(.filename | startswith("status/")) | select($only == "" or (.filename | contains($only)))
  | (.content | fromjson? ) as $s | select($s != null)
  | "[\(.filename | sub("status/";"") | sub(".txt";"")) \((now - $s.at/1000) | floor)s] " + ($s.rows | map("\(.[0])=\(.[1])") | join(" | "))'
