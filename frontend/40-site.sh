#!/bin/sh
# Picks the nginx config at startup: HTTPS if DOMAIN is set, otherwise HTTP
set -eu
if [ -n "${DOMAIN:-}" ]; then
  envsubst '${DOMAIN}' < /etc/nginx/https.conf.template > /etc/nginx/conf.d/site.conf
  echo "40-site.sh: HTTPS for $DOMAIN"
else
  cp /etc/nginx/http.conf /etc/nginx/conf.d/site.conf
  echo "40-site.sh: HTTP only (no DOMAIN set)"
fi

# Behind a proxy (Caddy, DSM), trust the visitor IP it sends,
# but only from REAL_IP_FROM. If it's not set, trust nobody.
if [ -n "${REAL_IP_FROM:-}" ]; then
  printf 'set_real_ip_from %s;\nreal_ip_header X-Forwarded-For;\n' "$REAL_IP_FROM" > /etc/nginx/conf.d/real-ip.conf
  echo "40-site.sh: trusting forwarded visitor IPs from $REAL_IP_FROM"
fi
