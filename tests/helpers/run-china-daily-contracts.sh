#!/usr/bin/env bash
# Only this retained-image data job uses the selection. Pre-release jobs run the full suite.
set -euo pipefail
# New suites run in release CI. Add a data-only dependency here deliberately.
required=(
  china-change-checkpoint
  china-generation-gc-queue
  china-generation-gc
  china-producer-version
  china-reg-gc-bounded
  china-reg-retention-resume
  china-retention-entry
  china-retention-maintenance-entry
  china-rollback-local-cleanup
  china-state
  daily-controller
  daily-entry
  daily-failure-diagnostic
  daily-release
  generation-checkpoint
  generation-read-retry
  generation-update-host
  prepare-generation
  private-generation
  private-output
  private-storage
  publication-lease
  release-host
  release-ssh
  retained-identity
  runtime-context
  serving-compatibility
)
selected=()
declare -A supplied=()
for candidate in "$@"; do supplied["$candidate"]=1; done
for name in "${required[@]}"; do
  suite="tests/catalog-next-$name.test.mjs"
  if [[ -z "${supplied[$suite]:-}" || ! -f "$suite" ]]; then
    echo "Missing required China generation contract: $suite" >&2
    exit 1
  fi
  selected+=("$suite")
done
printf 'Checking %s generation contracts\n' "${#selected[@]}"
node --import tsx --import ./tests/helpers/offline-fetch.mjs --test "${selected[@]}"
