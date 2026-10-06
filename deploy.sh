#!/bin/sh
# Deploys (or rolls back) this server to one version of the app.
#
#   ./deploy.sh              latest version on main
#   ./deploy.sh <commit-sha> that exact version (rollback: use an older sha)
#
# Steps: update this checkout → back up the database → pull the images CI
# built for that version → restart. Migrations run when the backend starts.
# Run from anywhere; needs `docker login ghcr.io` done once on this server.
# BACKUP_DIR (env) changes where database backups go, e.g. a NAS shared folder.

main() {
  set -eu
  cd "$(dirname "$0")"
  TAG="${1:-latest}"

  # Some NAS Docker packages only ship the older standalone "docker-compose".
  if docker compose version > /dev/null 2>&1; then
    compose() { docker compose "$@"; }
  else
    compose() { docker-compose "$@"; }
  fi

  # Server checkouts must not carry local edits (.env files are untracked and safe).
  if ! git diff --quiet || ! git diff --cached --quiet; then
    echo "!!  This checkout has uncommitted changes to tracked files — refusing to deploy."
    echo "    Commit them to the repo (or undo them with: git checkout -- .) and run again."
    git status --short
    exit 1
  fi

  echo "==> Updating checkout"
  git fetch origin main
  git reset --hard origin/main

  echo "==> Backing up the database"
  BACKUP_DIR="${BACKUP_DIR:-backups}"
  mkdir -p "$BACKUP_DIR"
  if [ -n "$(compose ps --status running -q postgres 2>/dev/null)" ]; then
    compose exec -T postgres sh -c 'pg_dump --no-owner --no-privileges -U "$POSTGRES_USER" "$POSTGRES_DB"' \
      | gzip > "$BACKUP_DIR/pre-deploy-$(date +%Y-%m-%d_%H%M%S).sql.gz"
    # Keep the newest 30 pre-deploy backups.
    ls -1t "$BACKUP_DIR"/pre-deploy-*.sql.gz | tail -n +31 | xargs -r rm -f
  else
    echo "    (database not running yet — first deploy, nothing to back up)"
  fi

  echo "==> Deploying version: $TAG"
  touch .env
  if grep -q '^IMAGE_TAG=' .env; then
    sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$TAG/" .env
  else
    echo "IMAGE_TAG=$TAG" >> .env
  fi
  compose pull backend frontend
  compose up -d

  echo "==> Checking the backend started (up to 90s)"
  STARTED=""
  for _ in $(seq 18); do
    sleep 5
    if compose logs backend --since 3m | grep -q "Listening"; then
      STARTED=1
      break
    fi
  done
  compose ps
  if [ -n "$STARTED" ]; then
    docker image prune -f > /dev/null
    echo "==> Done: $TAG is live"
  else
    echo "!!  Backend did not report 'Listening'. Check: docker compose logs backend"
    echo "    Roll back with: ./deploy.sh <previous-sha>   (database backup is in $BACKUP_DIR)"
    exit 1
  fi
}

# Wrapped in a function so the whole script is read before it runs —
# `git reset` above may replace this very file.
main "$@"
