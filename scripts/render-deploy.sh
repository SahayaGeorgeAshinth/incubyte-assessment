#!/usr/bin/env bash
# Starts a Render deploy through the service's deploy hook, then waits until the
# live site reports the expected commit on /api/version.
#   RENDER_DEPLOY_HOOK_URL  secret deploy hook from the Render dashboard (optional)
#   LIVE_URL                live site, e.g. https://tickethive-sl09.onrender.com
#   EXPECTED_COMMIT         commit that should end up live (github.sha in CI)
#   DEPLOY_TIMEOUT_SECONDS  how long to wait (default 1200)
#   POLL_SECONDS            gap between checks (default 15)
set -euo pipefail

if [ -z "${RENDER_DEPLOY_HOOK_URL:-}" ]; then
  echo "::notice::RENDER_DEPLOY_HOOK_URL is not set, so no deploy was started. See README 'Continuous deployment'."
  exit 0
fi
: "${LIVE_URL:?LIVE_URL is required}"
: "${EXPECTED_COMMIT:?EXPECTED_COMMIT is required}"
timeout="${DEPLOY_TIMEOUT_SECONDS:-1200}"
poll="${POLL_SECONDS:-15}"

echo "Starting Render deploy of ${EXPECTED_COMMIT:0:7}"
curl -fsS -X POST --max-time 30 "$RENDER_DEPLOY_HOOK_URL" -o /dev/null || {
  echo "::error::Render refused the deploy hook. Check the RENDER_DEPLOY_HOOK_URL secret."
  exit 1
}

deadline=$(( $(date +%s) + timeout ))
while :; do
  live=$(curl -fsS --max-time 30 "${LIVE_URL%/}/api/version" 2>/dev/null \
    | sed -n 's/.*"commit":"\([0-9a-f]*\)".*/\1/p' || true)
  if [ "$live" = "$EXPECTED_COMMIT" ]; then
    echo "Live site is running ${EXPECTED_COMMIT:0:7}"
    curl -fsS --max-time 30 "${LIVE_URL%/}/api/health" >/dev/null
    exit 0
  fi
  if [ "$(date +%s)" -ge "$deadline" ]; then
    echo "::error::After ${timeout}s the live site still reports '${live:-nothing}', not ${EXPECTED_COMMIT:0:7}. Check the deploy log in Render."
    exit 1
  fi
  echo "Live site reports '${live:-nothing}', waiting for ${EXPECTED_COMMIT:0:7}"
  sleep "$poll"
done
