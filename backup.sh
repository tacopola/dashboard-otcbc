#!/bin/sh
# Backs up everything the app stores: the database and the uploaded
# certificate files. Safe to run any time while the app is running.
#
#   ./backup.sh                manual backup → backups/manual/
#   ./backup.sh daily          daily backup  → backups/daily/
#   (deploy.sh runs ./backup.sh pre-deploy  → backups/pre-deploy/)
#
# Each run writes two files into backups/<label>/:
#   <label>-<time>.sql.gz            database
#   <label>-<time>-uploads.tar.gz    uploaded files
# The newest KEEP (default 30) in each folder are kept; older ones are deleted.
# BACKUP_DIR (env) changes where they go, e.g. a NAS shared folder that is
# itself copied off this machine.
#
# Daily at 2am Singapore time on a UTC server (crontab -e):
#   0 18 * * * cd /root/dashboard-otcbc && ./backup.sh daily >> backups/cron.log 2>&1
#
# Restore (stop the app first: docker compose stop backend):
#   gunzip -c backups/<label>/<file>.sql.gz \
#     | docker compose exec -T postgres sh -c 'psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
#   docker compose run --rm --no-deps -T --entrypoint sh backend \
#     -c 'tar xzf - -C /app/uploads' < backups/<label>/<file>-uploads.tar.gz
#   docker compose start backend

main() {
  set -eu
  cd "$(dirname "$0")"
  LABEL="${1:-manual}"
  DIR="${BACKUP_DIR:-backups}/$LABEL"
  KEEP="${KEEP:-30}"
  STAMP="$(date +%Y-%m-%d_%H%M%S)"

  # Some NAS Docker packages only ship the older standalone "docker-compose".
  if docker compose version > /dev/null 2>&1; then
    compose() { docker compose "$@"; }
  else
    compose() { docker-compose "$@"; }
  fi

  mkdir -p "$DIR"
  DB_FILE="$DIR/$LABEL-$STAMP.sql.gz"
  UPLOADS_FILE="$DIR/$LABEL-$STAMP-uploads.tar.gz"

  # Written to a .part file first so a failed run never leaves a backup
  # that looks complete. --clean lets a restore overwrite the current data.
  echo "==> Backing up the database → $DB_FILE"
  compose exec -T postgres sh -c 'set -o pipefail; pg_dump --clean --if-exists --no-owner --no-privileges -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip' \
    > "$DB_FILE.part"
  mv "$DB_FILE.part" "$DB_FILE"

  # A throwaway container with the uploads volume, so this works even when
  # the backend is stopped.
  echo "==> Backing up uploaded files → $UPLOADS_FILE"
  compose run --rm --no-deps -T --entrypoint sh backend -c 'tar czf - -C /app/uploads .' \
    > "$UPLOADS_FILE.part"
  mv "$UPLOADS_FILE.part" "$UPLOADS_FILE"

  # Keep the newest $KEEP in this folder.
  ls -1t "$DIR"/*.sql.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f
  ls -1t "$DIR"/*-uploads.tar.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f

  echo "==> Done ($(du -h "$DB_FILE" | cut -f1) database, $(du -h "$UPLOADS_FILE" | cut -f1) uploads)"
}

main "$@"
