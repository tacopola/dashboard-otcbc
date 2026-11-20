#!/bin/sh
# Deploys the app, or rolls back to an older version.
#   ./scripts/deploy.sh          latest version on main
#   ./scripts/deploy.sh <sha>    a specific version (an older sha rolls back)
# Steps: update the code, back up, pull the images CI built, restart.
# Only commits that passed CI have images, so a failed commit can't be deployed.
# Needs `docker login ghcr.io` once. BACKUP_DIR changes where backups go.

main() {
  set -eu
  cd "$(dirname "$0")/.."

  # Some NAS only have the older docker-compose command
  if docker compose version > /dev/null 2>&1; then
    compose() { docker compose "$@"; }
  else
    compose() { docker-compose "$@"; }
  fi

  # Don't deploy if someone edited files on the server (.env files are fine)
  if ! git diff --quiet || ! git diff --cached --quiet; then
    echo "!!  This checkout has uncommitted changes to tracked files — refusing to deploy."
    echo "    Commit them to the repo (or undo them with: git checkout -- .) and run again."
    git status --short
    exit 1
  fi

  echo "==> Updating checkout"
  git fetch origin main
  git reset --hard origin/main
  # Images are tagged with the full sha, short ones work too
  TAG="$(git rev-parse --verify "${1:-origin/main}^{commit}")"

  echo "==> Pulling the images CI built for $TAG"
  if ! IMAGE_TAG="$TAG" compose pull backend frontend; then
    echo "!!  No images for $TAG. CI is still running or its checks failed:"
    echo "    see the repo's Actions tab. Nothing was changed on this server."
    exit 1
  fi

  if [ -n "$(compose ps --status running -q postgres 2>/dev/null)" ]; then
    ./scripts/backup.sh pre-deploy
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
    # Remove older images of this app to save disk
    docker images --format '{{.Repository}}:{{.Tag}}' | grep 'dashboard-otcbc-' \
      | grep -v ":$TAG\$" | xargs -r docker rmi > /dev/null 2>&1 || true
    docker image prune -f > /dev/null
    echo "==> Done: $TAG is live"
  else
    echo "!!  Backend did not report 'Listening'. Check: docker compose logs backend"
    echo "    Roll back with: ./scripts/deploy.sh <previous-sha>   (backup is in ${BACKUP_DIR:-backups}/pre-deploy)"
    exit 1
  fi
}

# Wrapped in main() because git reset above can replace this file while it runs
main "$@"
