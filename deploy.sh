#!/bin/sh
# Deploys (or rolls back) this server to one version of the app.
#
#   ./deploy.sh              latest version on main
#   ./deploy.sh <commit-sha> that exact version (rollback: use an older sha)
#
# Steps: update this checkout → back up (./backup.sh) → pull the images CI
# built for that version → restart. Migrations run when the backend starts.
# CI only publishes images for commits that passed its checks, so a commit
# that failed (or hasn't finished) CI can't be deployed.
# Run from anywhere; needs `docker login ghcr.io` done once on this server.
# BACKUP_DIR (env) changes where backups go, e.g. a NAS shared folder.

main() {
  set -eu
  cd "$(dirname "$0")"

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
  # Images are tagged with the full commit sha; accept short ones too.
  TAG="$(git rev-parse --verify "${1:-origin/main}^{commit}")"

  echo "==> Pulling the images CI built for $TAG"
  if ! IMAGE_TAG="$TAG" compose pull backend frontend; then
    echo "!!  No images for $TAG. CI is still running or its checks failed:"
    echo "    see the repo's Actions tab. Nothing was changed on this server."
    exit 1
  fi

  if [ -n "$(compose ps --status running -q postgres 2>/dev/null)" ]; then
    ./backup.sh pre-deploy
  else
    echo "==> Database not running yet: first deploy, nothing to back up"
  fi

  echo "==> Deploying version: $TAG"
  touch .env
  if grep -q '^IMAGE_TAG=' .env; then
    sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$TAG/" .env
  else
    echo "IMAGE_TAG=$TAG" >> .env
  fi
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
    # Free disk: drop this app's older images (a rollback pulls them again).
    docker images --format '{{.Repository}}:{{.Tag}}' | grep 'dashboard-otcbc-' \
      | grep -v ":$TAG\$" | xargs -r docker rmi > /dev/null 2>&1 || true
    docker image prune -f > /dev/null
    echo "==> Done: $TAG is live"
  else
    echo "!!  Backend did not report 'Listening'. Check: docker compose logs backend"
    echo "    Roll back with: ./deploy.sh <previous-sha>   (backup is in ${BACKUP_DIR:-backups}/pre-deploy)"
    exit 1
  fi
}

# Wrapped in a function so the whole script is read before it runs —
# `git reset` above may replace this very file.
main "$@"
