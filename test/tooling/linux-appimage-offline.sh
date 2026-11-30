#!/usr/bin/env bash
set -euo pipefail

if [[ $(id -u) == 0 || $(getconf GNU_LIBC_VERSION) != 'glibc 2.35' ]]; then
  echo "Expected an unprivileged Ubuntu 22.04 smoke test" >&2
  exit 1
fi
devices=$(ip -o link show | cut -d: -f2 | tr -d ' ')
if [[ $devices != lo ]]; then
  echo "The offline smoke test requires a network namespace with only loopback" >&2
  exit 1
fi

mkdir -p target/native-ci
exec dbus-run-session -- xvfb-run --auto-servernum \
  --server-args="-screen 0 1440x900x24 -nolisten tcp" bash -eu -c '
    openbox >target/native-ci/openbox-appimage.log 2>&1 &
    wm_pid=$!
    trap "kill $wm_pid 2>/dev/null || true" EXIT
    for attempt in $(seq 1 40); do
      if wmctrl -m >/dev/null 2>&1; then break; fi
      sleep 0.1
    done
    wmctrl -m
    node scripts/ci-command-log.mjs target/native-ci/linux-appimage-smoke.log npm run test:linux-appimage-smoke
  '
