#!/usr/bin/env bash
# Only this retained-image data job uses the selection. Pre-release jobs run the full suite.
set -euo pipefail
selected=()
boundaries=()
for suite in "$@"; do
  case "$suite" in
    # These two source contracts explicitly test that China has no dependency on the legacy publisher.
    tests/catalog-next-japan-legacy-retired.test.mjs|tests/catalog-next-japan-source-boundary.test.mjs) boundaries+=("$suite"); continue ;;
    *-continuity.test.mjs|*-china-*.test.mjs|*-daily-*.test.mjs) ;;
    tests/catalog-next-georgia-*|tests/catalog-next-green-*|tests/catalog-next-parser-market-*) continue ;;
    tests/catalog-next-europe-*|tests/catalog-next-korea-*|tests/catalog-next-uae-*|tests/catalog-next-japan-*) continue ;;
  esac
  selected+=("$suite")
done
for required in daily-controller daily-release daily-entry generation-update-host china-producer-version release-host; do
  [[ " ${selected[*]} " == *" tests/catalog-next-$required.test.mjs "* ]] || exit 1
done
[[ ${#boundaries[@]} == 2 ]] || exit 1
# Only run the assertions on the China workflow. Full files run at release time.
node --import tsx --import ./tests/helpers/offline-fetch.mjs --test --test-name-pattern='accepted China (runtime stays frozen|daily feed)' "${boundaries[@]}"
printf 'Checking %s China and shared contract files\n' "${#selected[@]}"
node --import tsx --import ./tests/helpers/offline-fetch.mjs --test "${selected[@]}" tests/release-speed-guard-contract.test.mjs
