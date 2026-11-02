#!/bin/sh
# Rehearses this release's migration on a copy of production, before deploying it.
# Run it on the server (the backup holds real data; don't copy it elsewhere):
#   ./backup.sh                                     # a fresh backup
#   ./rehearse-migration.sh backups/manual/<file>.sql.gz <sha-to-deploy>
# It restores the backup into a throwaway Postgres container (no ports, removed at
# the end), migrates it with the new image and the real keys from backend/.env,
# checks every NRIC/FIN and 2FA secret, rolls back, checks the rollback, and
# migrates again. Production's database is never touched.

main() {
  set -eu
  cd "$(dirname "$0")"
  DUMP="${1:?usage: ./rehearse-migration.sh <backup.sql.gz> [image-tag]}"
  TAG="${2:-latest}"
  IMAGE="${IMAGE_PREFIX:-ghcr.io/tacopola/dashboard-otcbc}-backend:$TAG"
  NAME="rehearse-$$"
  URL="postgres://rehearse:rehearse@$NAME-db:5432/rehearse"

  docker network create "$NAME" > /dev/null
  trap 'docker rm -f "$NAME-db" > /dev/null 2>&1; docker network rm "$NAME" > /dev/null 2>&1' EXIT
  docker run -d --name "$NAME-db" --network "$NAME" \
    -e POSTGRES_USER=rehearse -e POSTGRES_PASSWORD=rehearse -e POSTGRES_DB=rehearse \
    postgres:16-alpine > /dev/null
  until docker exec "$NAME-db" pg_isready -U rehearse -d rehearse > /dev/null 2>&1; do sleep 1; done
  sleep 2

  echo "==> Restoring $DUMP"
  gunzip -c "$DUMP" | docker exec -i "$NAME-db" psql -q -U rehearse -d rehearse > /dev/null
  # What every NRIC/FIN must decrypt to (only in this throwaway copy)
  docker exec "$NAME-db" psql -q -U rehearse -d rehearse -c \
    "create table rehearsal_nric as select id, nric_fin from employees where nric_fin is not null"

  run() {
    docker run --rm --network "$NAME" --env-file backend/.env -e NODE_ENV=production \
      -e DATABASE_URL="$URL" -e MIGRATION_DATABASE_URL="$URL" -e APP_DB_PASSWORD=rehearse-only \
      "$IMAGE" "$@"
  }

  echo "==> Migrating with $IMAGE"
  run npm run -s db:migrate
  echo "==> Checking"
  run npx tsx scripts/verify-upgrade.ts
  echo "==> Rolling back"
  run npx tsx scripts/rollback/0015_auth_hardening.ts
  echo "==> Migrating again after the rollback"
  run npm run -s db:migrate
  run npx tsx scripts/verify-upgrade.ts
  echo "==> Rehearsal passed. Safe to deploy $TAG."
}

main "$@"
