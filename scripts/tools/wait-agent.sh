#!/usr/bin/env bash
# Waits for the game to connect, pushes the control agent, then waits until it was started in the game.
set -uo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
BB="$HERE/bb.sh"
DEADLINE=$(( $(date +%s) + ${1:-7200} ))
expired() { [ "$(date +%s)" -ge "$DEADLINE" ]; }

until [ "$("$BB" status 2>/dev/null | jq -r '.data.connected' 2>/dev/null)" = "true" ]; do
  expired && { echo "TIMEOUT waiting for game connection"; exit 1; }
  sleep 3
done
echo "game connected"
PUSHED_MS=$(( $(date +%s) * 1000 ))
"$BB" push "$HERE/../claude/agent.js" claude/agent.js; echo
until ALIVE="$("$BB" get claude/alive.txt 2>/dev/null | jq -r '.data // 0' 2>/dev/null)" && [ "${ALIVE:-0}" -ge "$PUSHED_MS" ] 2>/dev/null; do
  expired && { echo "TIMEOUT waiting for agent start"; exit 1; }
  sleep 3
done
echo "agent running"
