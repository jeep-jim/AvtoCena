#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 4 ]]; then
  echo 'Usage: observe-reg-catalog.sh china|aleado key known-hosts destination' >&2
  exit 64
fi
case "$1" in
  china) program=scripts/catalog-next/china-live.py; command='timeout 75 python3 -I - observe' ;;
  aleado) program=scripts/catalog-next/aleado-live-observe.py; command='timeout 75 python3 -I -' ;;
  *) echo 'Unsupported REG catalog observer' >&2; exit 64 ;;
esac
key=$2
known_hosts=$3
destination=$4
work=$(mktemp -d "${RUNNER_TEMP:-/tmp}/reg-observer.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
out="$work/snapshot"
err="$work/ssh.err"

for attempt in 1 2; do
  if ssh -i "$key" -o BatchMode=yes -o ConnectTimeout=15 -o ConnectionAttempts=3 \
      -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$known_hosts" \
      "$destination" "$command" < "$program" > "$out" 2> "$err"; then
    cat "$err" >&2
    cat "$out"
    exit 0
  else
    status=$?
  fi

  cat "$err" >&2
  # This diagnostic is emitted before SSH can run the fixed observer command.
  # Never retry a command failure or accept any output from a failed attempt.
  if [[ "$attempt" == 2 || "$status" != 255 || -s "$out" ]] ||
     ! grep -Eq '^kex_exchange_identification: (read: Connection reset by peer|Connection closed by remote host)$' "$err"; then
    exit "$status"
  fi
  echo 'Retrying the REG observation after SSH key exchange was interrupted' >&2
done
