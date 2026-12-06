#!/usr/bin/env bash
# Runs in the container of test/pictures/Dockerfile, which scripts/screenshots.sh starts
# with the repository at /work, read-only: builds the app in a copy, starts it on a
# virtual screen and photographs it with test/pictures/pictures.mjs. The pictures
# leave as a tar archive on stdout, everything else goes to stderr; those that were
# taken leave also when a later one fails, which the exit status says.
#
# The app keeps the sandbox of Chromium on for every page, and Chromium refuses to run
# as root, so the app runs as the user node, with the setuid helper of Electron as its
# sandbox: the container gets SYS_ADMIN for it, as namespaces of users are closed.
set -euo pipefail

app=/tmp/app
mkdir -p "$app" /tmp/pictures
tar --create --file - --directory /work \
  --exclude=./node_modules --exclude=./dist --exclude=./release --exclude=./.git \
  --exclude=./.venv-docs --exclude=./site . | tar --extract --file - --directory "$app"
cd "$app"
{
  npm ci --ignore-scripts --no-audit --no-fund
  npm run --silent build
  node scripts/fetch-electron.mjs
} >&2
chown -R node:node "$app" /tmp/pictures
chown root:root node_modules/electron/dist/chrome-sandbox
chmod 4755 node_modules/electron/dist/chrome-sandbox
status=0
setpriv --reuid=node --regid=node --init-groups env HOME=/home/node \
  xvfb-run --auto-servernum --server-args="-screen 0 1600x1000x24" \
  node test/pictures/pictures.mjs "$@" >&2 || status=$?
tar --create --file - --directory /tmp/pictures .
exit "$status"
