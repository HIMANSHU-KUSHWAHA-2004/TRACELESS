#!/bin/sh
set -eu

mkdir -p /tmp/chrome-profile
sleep 2

exec chromium \
  --no-sandbox \
  --disable-dev-shm-usage \
  --disable-gpu \
  --user-data-dir=/tmp/chrome-profile \
  --window-size=1440,900 \
  --remote-debugging-address=0.0.0.0 \
  --remote-debugging-port=9222 \
  --homepage="$TARGET_URL" \
  "$TARGET_URL"

