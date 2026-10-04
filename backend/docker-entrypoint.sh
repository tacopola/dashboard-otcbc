#!/bin/sh
# Runs as root only long enough to make the uploads folder writable by the
# app user, then starts the app as the unprivileged "node" user.
set -e
UPLOADS="${UPLOADS_DIR:-/app/uploads}"
mkdir -p "$UPLOADS"
chown -R node:node "$UPLOADS" 2>/dev/null || echo "[entrypoint] warning: could not change owner of $UPLOADS"
exec su-exec node "$@"
