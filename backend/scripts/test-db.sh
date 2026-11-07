#!/bin/sh
# Runs every test, database ones included, against a fresh throwaway Postgres:
#   npm run test:db                          everything
#   npm run test:db -- tests/security.test.ts   one file
#   npm run test:db -- -t "lockout"             tests by name
# The database lives in a temporary container that is removed at the end, so it
# never touches your dev or production data. Needs Docker running.
set -eu
cd "$(dirname "$0")/.."

if ! docker info > /dev/null 2>&1; then
  echo "Docker isn't running. Start Docker Desktop (WSL integration on) and try again."
  exit 1
fi

NAME="compliance-tracker-test-$$"
# A random free port on this machine only
docker run -d --rm --name "$NAME" -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test \
  -e POSTGRES_DB=test -p 127.0.0.1::5432 postgres:16-alpine > /dev/null
trap 'docker stop "$NAME" > /dev/null 2>&1' EXIT INT TERM

# Over TCP it only answers once setup has finished (not during the first init)
until docker exec "$NAME" pg_isready -q -U test -h 127.0.0.1; do sleep 1; done
PORT="$(docker port "$NAME" 5432/tcp | head -1 | sed 's/.*://')"
URL="postgres://test:test@127.0.0.1:$PORT/test"

echo "==> Migrating the test database"
DATABASE_URL="$URL" npx tsx scripts/migrate.ts > /dev/null

echo "==> Running the tests"
TEST_DATABASE_URL="$URL" TEST_OWNER_DATABASE_URL="$URL" npx vitest run "$@"
