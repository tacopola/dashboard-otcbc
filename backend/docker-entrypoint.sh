#!/bin/sh
# Fix the uploads folder owner as root, then run the app as the "node" user
set -e
UPLOADS="${UPLOADS_DIR:-/app/uploads}"
mkdir -p "$UPLOADS"
chown -R node:node "$UPLOADS" 2>/dev/null || echo "[entrypoint] warning: could not change owner of $UPLOADS"
exec su-exec node "$@"
