#!/bin/sh
# Backs up the database and uploaded files. Safe to run while the app is up.
#   ./scripts/backup.sh          -> backups/manual/
#   ./scripts/backup.sh daily    -> backups/daily/
#   (deploy.sh uses ./scripts/backup.sh pre-deploy -> backups/pre-deploy/)
# Keeps the newest 30 in each folder (KEEP changes it). BACKUP_DIR changes the folder.
#
# Daily at 2am Singapore time on a UTC server (crontab -e):
#   0 18 * * * cd /root/dashboard-otcbc && ./scripts/backup.sh daily >> backups/cron.log 2>&1
#
# Restore (stop the app first: docker compose stop backend):
#   gunzip -c backups/<label>/<file>.sql.gz \
#     | docker compose exec -T postgres sh -c 'psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
#   docker compose run --rm --no-deps -T --entrypoint sh backend \
#     -c 'tar xzf - -C /app/uploads' < backups/<label>/<file>-uploads.tar.gz
#   docker compose start backend

main() {
  set -eu
  cd "$(dirname "$0")/.."
  LABEL="${1:-manual}"
  DIR="${BACKUP_DIR:-backups}/$LABEL"
  KEEP="${KEEP:-30}"
  STAMP="$(date +%Y-%m-%d_%H%M%S)"

  # Some NAS only have the older docker-compose command
  if docker compose version > /dev/null 2>&1; then
    compose() { docker compose "$@"; }
  else
    compose() { docker-compose "$@"; }
  fi

  mkdir -p "$DIR"
  DB_FILE="$DIR/$LABEL-$STAMP.sql.gz"
  UPLOADS_FILE="$DIR/$LABEL-$STAMP-uploads.tar.gz"

  # Write to .part first so a failed run doesn't look like a good backup.
  # --clean lets a restore replace the current data.
  echo "==> Backing up the database → $DB_FILE"
  compose exec -T postgres sh -c 'set -o pipefail; pg_dump --clean --if-exists --no-owner --no-privileges -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip' \
    > "$DB_FILE.part"
  mv "$DB_FILE.part" "$DB_FILE"

  # Uses a temporary container, so it works even if the backend is stopped
  echo "==> Backing up uploaded files → $UPLOADS_FILE"
  compose run --rm --no-deps -T --entrypoint sh backend -c 'tar czf - -C /app/uploads .' \
    > "$UPLOADS_FILE.part"
  mv "$UPLOADS_FILE.part" "$UPLOADS_FILE"

  # Keep only the newest $KEEP
  ls -1t "$DIR"/*.sql.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f
  ls -1t "$DIR"/*-uploads.tar.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f

  echo "==> Done ($(du -h "$DB_FILE" | cut -f1) database, $(du -h "$UPLOADS_FILE" | cut -f1) uploads)"
}

main "$@"
