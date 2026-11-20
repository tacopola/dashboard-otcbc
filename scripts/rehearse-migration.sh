#!/bin/sh
# Rehearses a release's migrations on a copy of production, before deploying it.
# Run it on the server after CI built the release's images (the backup holds real
# data; don't copy it elsewhere):
#   git pull                                        # this script, as of the release
#   ./scripts/backup.sh                                     # a fresh backup
#   ./scripts/rehearse-migration.sh backups/manual/<file>.sql.gz <sha-to-deploy>
# It restores the backup into a throwaway Postgres container (no ports, removed at
# the end), migrates it with the new image and the real keys from backend/.env,
# checks every NRIC/FIN, 2FA secret and account, rolls back every migration it applied
# (newest first, with backend/scripts/rollback/), and migrates again.
# Production's database is never touched.

main() {
  set -eu
  cd "$(dirname "$0")/.."
  DUMP="${1:?usage: ./scripts/rehearse-migration.sh <backup.sql.gz> [image-tag]}"
  TAG="${2:-latest}"
  IMAGE="${IMAGE_PREFIX:-ghcr.io/tacopola/dashboard-otcbc}-backend:$TAG"
  # A broken or missing backup must stop here, not restore an empty database
  gunzip -t "$DUMP"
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

  BEFORE="$(docker exec "$NAME-db" psql -tA -U rehearse -d rehearse \
    -c "select count(*) from drizzle.__drizzle_migrations")"

  echo "==> Migrating with $IMAGE"
  run npm run -s db:migrate
  echo "==> Checking"
  run npx tsx scripts/verify-upgrade.ts
  # Rollback scripts are named after their migration (0016_... is migration 16)
  for script in $(run ls scripts/rollback | sort -r); do
    number="$(echo "$script" | cut -c1-4 | sed 's/^0*//')"
    if [ "${number:-0}" -ge "$BEFORE" ]; then
      echo "==> Rolling back ${script%.ts}"
      run npx tsx "scripts/rollback/$script"
    fi
  done
  echo "==> Migrating again after the rollback"
  run npm run -s db:migrate
  run npx tsx scripts/verify-upgrade.ts
  echo "==> Rehearsal passed. Safe to deploy $TAG."
}

main "$@"
