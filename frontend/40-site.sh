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

# Behind a reverse proxy (Caddy, DSM): trust the visitor IP it forwards, but
# only from REAL_IP_FROM (the proxy's address range), so the per-IP sign-in
# limit sees each visitor instead of the proxy. Unset = trust nobody.
if [ -n "${REAL_IP_FROM:-}" ]; then
  printf 'set_real_ip_from %s;\nreal_ip_header X-Forwarded-For;\n' "$REAL_IP_FROM" > /etc/nginx/conf.d/real-ip.conf
  echo "40-site.sh: trusting forwarded visitor IPs from $REAL_IP_FROM"
fi
