#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 4 ]]; then
  echo 'Usage: aleado-ssh-once.sh destination known-hosts key remote-script' >&2
  exit 64
fi
destination=$1
known_hosts=$2
key=$3
remote_script=$4
master_dir=$(mktemp -d "${RUNNER_TEMP:-/tmp}/aleado-ssh.XXXXXXXX")
socket="$master_dir/control"
diagnostic="$master_dir/connect.err"

cleanup() {
  local result=$?
  trap - EXIT
  if [[ -S "$socket" ]]; then
    timeout 5s ssh -S "$socket" -O exit "$destination" >/dev/null 2>&1 || true
  fi
  rm -rf -- "$master_dir"
  exit "$result"
}
trap cleanup EXIT

# Authenticate without opening a remote command channel. Only this phase is retried.
for attempt in 1 2 3 4 5; do
  if timeout 25s ssh -i "$key" -o BatchMode=yes -o ServerAliveInterval=15 \
      -o ServerAliveCountMax=8 -o ConnectTimeout=20 -o ConnectionAttempts=1 \
      -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$known_hosts" \
      -S "$socket" -o ControlMaster=yes -o ControlPersist=no -fNT "$destination" \
      2>"$diagnostic"; then
    break
  else
    result=$?
  fi
  if [[ -s "$diagnostic" ]]; then
    cat "$diagnostic" >&2
  fi
  if [[ "$attempt" == 5 && ! -S "$socket" && "$result" == 255 && -n "${ALEADO_RETRY_OUTPUT:-}" ]] &&
     grep -Eq '^ssh: connect to host .* port 22: Connection timed out[[:space:]]*$' "$diagnostic"; then
    # No remote command has been sent. Only a predecessor job can defer.
    echo 'retry=true' >> "$ALEADO_RETRY_OUTPUT"
    echo '::warning::SSH unavailable before sending payload; deferring to fresh runner'
    exit 0
  fi
  if [[ -S "$socket" || "$attempt" == 5 ]]; then
    if [[ "$result" == 124 ]]; then
      echo 'Aleado SSH connection deadline exceeded' >&2
    fi
    exit "$result"
  fi
  if [[ "$result" != 124 ]] &&
     ! { [[ "$result" == 255 ]] && grep -Eq \
         '^(ssh: connect to host .* port 22: Connection timed out|Connection (closed|reset) by .* port 22|kex_exchange_identification: read: Connection reset by peer)[[:space:]]*$' "$diagnostic"; }; then
    exit "$result"
  fi
  echo "Aleado SSH connection attempt $attempt failed before sending the script" >&2
  sleep 2
done

# A dead control socket is an error. Never open a second connection or resend
# the script once it could have run.
ssh -S "$socket" -o ControlMaster=no -o ProxyCommand=false -o BatchMode=yes \
  "$destination" 'python3 -' < "$remote_script"
