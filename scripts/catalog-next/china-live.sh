#!/usr/bin/env bash
set -euo pipefail
key_file=$(mktemp)
trap 'rm -f "$key_file"' EXIT
printf '%s\n' "$SSH_PRIVATE_KEY" > "$key_file"
unset SSH_PRIVATE_KEY
opts=(-i "$key_file" -o BatchMode=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=8 -o ConnectTimeout=15 -o ConnectionAttempts=5 -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$GITHUB_WORKSPACE/docs/operations/regcloud-staging-known-hosts")
host=root@151.248.113.177
remote() { ssh "${opts[@]}" "$host" python3 - "$@" < scripts/catalog-next/china-live.py; }
case "$1" in
 due) remote due | tee "$RUNNER_TEMP/china-window"; grep -E '^(due|reference)=' "$RUNNER_TEMP/china-window" >> "$GITHUB_OUTPUT";;
 verify|publish)
  [[ "$2" =~ ^gen_china_[0-9]+_[0-9]+$ && "$3" =~ ^[0-9a-f]{64}$ ]]
  if [[ $1 == publish ]]; then
   dir=/var/lib/avtocena-china-verified/$2
   (
    ssh "${opts[@]}" "$host" "set -e; test \$(df -Pk /var/lib | tail -1 | awk '{print \$4}') -gt 32000000; umask 077; mkdir -p /var/lib/avtocena-china-verified; mkdir $dir; touch $dir/.china-managed"
    cd generation
    sha256sum GENERATION.json source-ref.json details.sqlite query.sqlite FILTER_SEMANTICS.json FX_RECEIPT.json RECONCILIATION.json DISPOSITIONS.ndjson > checks
    tar cf - GENERATION.json source-ref.json details.sqlite query.sqlite FILTER_SEMANTICS.json FX_RECEIPT.json RECONCILIATION.json DISPOSITIONS.ndjson checks | gzip -1 | ssh "${opts[@]}" "$host" "set -e; cd $dir; tar xzf -; sha256sum -c checks; chmod 644 *.json *.sqlite *.ndjson; chmod 755 .; touch .verified"
   )
  fi
  remote "$1" "$2" "$3";;
 *) exit 1;;
esac
