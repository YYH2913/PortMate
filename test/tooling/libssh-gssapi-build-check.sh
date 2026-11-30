#!/usr/bin/env bash
set -euo pipefail

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "libssh GSSAPI build check currently supports Linux only" >&2
  exit 1
fi

for command in cargo jq ldd nm pkg-config readelf; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "required command is unavailable: $command" >&2
    echo "Debian/Ubuntu test dependencies: sudo apt install libssh-dev libkrb5-dev pkg-config jq binutils" >&2
    exit 1
  fi
done

if ! pkg-config --atleast-version=0.9.7 libssh && ! pkg-config --exists krb5-gssapi; then
  echo "Install libssh >= 0.9.7 or the Kerberos development files (libkrb5-dev for vendored libssh)" >&2
  exit 1
fi

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root_dir"

binary="$({
  cargo test --locked -p libssh-rs --no-run --message-format=json-render-diagnostics
} | jq -r '
  select(
    .reason == "compiler-artifact"
    and .target.name == "libssh_rs"
    and .profile.test == true
    and .executable != null
  )
  | .executable
' | tail -n 1)"

if [[ -z "$binary" || ! -x "$binary" ]]; then
  echo "cargo did not report the libssh-rs test executable" >&2
  exit 1
fi

gssapi_consumer="$(ldd "$binary" | awk '$1 ~ /^libssh\.so/ && $2 == "=>" { print $3 }')"
if [[ -z "$gssapi_consumer" ]]; then
  if ! nm "$binary" | awk '$NF == "ssh_userauth_gssapi" && $(NF-1) ~ /^[Tt]$/ { found=1 } END { exit !found }'; then
    echo "libssh-rs test executable does not contain vendored ssh_userauth_gssapi" >&2
    exit 1
  fi
  gssapi_consumer="$binary"
elif ! nm -D "$binary" | awk '$NF ~ /^ssh_userauth_gssapi(@|$)/ { found=1 } END { exit !found }'; then
  echo "libssh-rs test executable does not reference ssh_userauth_gssapi" >&2
  exit 1
fi
if ! readelf -d "$gssapi_consumer" \
  | awk '/NEEDED/ && /libgssapi/ { found=1 } END { exit !found }'; then
  echo "libssh lacks a GSSAPI runtime dependency: $gssapi_consumer" >&2
  exit 1
fi

echo "libssh GSSAPI build check passed: $gssapi_consumer"
