#!/usr/bin/env bash
# Compact view of the manager's status file.
set -euo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
"$HERE/bb.sh" get status.txt | jq -r '.data | fromjson
  | "age \((now - .at/1000) | floor)s  level \(.level)  money \(.money | floor)  rooted \(.rooted)/\(.servers)  free \(.free)  waves \(.waves)",
    (.targets[] | "  \(.host): money \(.money)%  sec +\(.sec)  busy \(.busy)s  value \(.value)  \(.wave // {} | tojson)")'
