#!/bin/bash
# Verify OPS HTTP + HTTPS APIs respond after install/upgrade.
set -euo pipefail

HTTP_URL="${1:-http://127.0.0.1:9102/api/v1/health}"
HTTPS_URL="${2:-https://127.0.0.1:9103/api/v1/health}"
TRIES="${3:-15}"
SLEEP="${4:-1}"

for i in $(seq 1 "$TRIES"); do
  HTTP_OK=0
  HTTPS_OK=0
  curl -fsS --max-time 2 "$HTTP_URL" >/dev/null 2>&1 && HTTP_OK=1
  curl -fsSk --max-time 2 "$HTTPS_URL" >/dev/null 2>&1 && HTTPS_OK=1
  if [ "$HTTP_OK" -eq 1 ] && [ "$HTTPS_OK" -eq 1 ]; then
    echo "OPS Device Service OK (HTTP + HTTPS)."
    exit 0
  fi
  sleep "$SLEEP"
done

echo "ERROR: OPS Device Service did not become ready." >&2
echo "  HTTP:  $HTTP_URL" >&2
echo "  HTTPS: $HTTPS_URL" >&2
echo "  Check: journalctl -u ops-device-service -n 50 --no-pager" >&2
exit 1
