#!/bin/sh
# Picks the server config before nginx starts: HTTPS for $DOMAIN when it's
# set, otherwise plain HTTP (local runs, or a NAS behind its own proxy).
set -eu
if [ -n "${DOMAIN:-}" ]; then
  envsubst '${DOMAIN}' < /etc/nginx/https.conf.template > /etc/nginx/conf.d/site.conf
  echo "40-site.sh: HTTPS for $DOMAIN"
else
  cp /etc/nginx/http.conf /etc/nginx/conf.d/site.conf
  echo "40-site.sh: HTTP only (no DOMAIN set)"
fi
