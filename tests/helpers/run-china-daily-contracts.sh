#!/usr/bin/env bash
# Only this retained-image data job uses the selection. Pre-release jobs run the full suite.
set -euo pipefail
selected=()
for suite in "$@"; do
  case "$suite" in
    tests/catalog-next-china-browser-*) continue ;;
    tests/catalog-next-china-*|tests/catalog-next-daily-*|tests/catalog-next-generation-*|tests/catalog-next-private-*) selected+=("$suite") ;;
    tests/catalog-next-prepare-generation.*|tests/catalog-next-publication-lease.*|tests/catalog-next-retained-identity.*|tests/catalog-next-runtime-context.*|tests/catalog-next-serving-compatibility.*|tests/catalog-next-release-host.*|tests/catalog-next-release-ssh.*) selected+=("$suite") ;;
  esac
done
for required in daily-controller daily-release daily-entry generation-update-host china-producer-version release-host; do
  [[ " ${selected[*]} " == *" tests/catalog-next-$required.test.mjs "* ]] || exit 1
done
printf 'Checking %s generation contracts\n' "${#selected[@]}"
node --import tsx --import ./tests/helpers/offline-fetch.mjs --test "${selected[@]}"
