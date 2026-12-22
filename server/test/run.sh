#!/usr/bin/env bash
# Starts a throwaway PostgreSQL + Redis, the real server and worker, then runs the end-to-end checks.
set -euo pipefail
cd "$(dirname "$0")/.."
PG=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=$(mktemp -d); AS=""
if [ "$(id -u)" = 0 ]; then chown postgres "$D"; AS="su postgres -c"; fi
run() { if [ -n "$AS" ]; then su postgres -c "cd / && $1"; else bash -c "$1"; fi; }
cleanup() { kill $(jobs -p) 2>/dev/null || true; run "$PG/pg_ctl -D $D/d stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$D"; }
trap cleanup EXIT
run "$PG/initdb -D $D/d -U postgres -A trust >/dev/null 2>&1 && $PG/pg_ctl -w -D $D/d -o '-p 5498 -k $D' -l $D/log start >/dev/null"
redis-server --port 6398 --save '' --daemonize no >/dev/null &
H=127.0.0.1:5498
psql -h 127.0.0.1 -p 5498 -U postgres -qc 'create database wakeel' -c 'create database iso'
psql -h 127.0.0.1 -p 5498 -U postgres -d iso -q -v ON_ERROR_STOP=1 -f db/schema.sql
psql -h 127.0.0.1 -p 5498 -U postgres -d iso -qAt -f db/schema_test.sql | grep -c '^ok' | sed 's/$/ database checks passed/'
export DATABASE_URL_OWNER=postgres://postgres@$H/wakeel APP_DB_PASSWORD=a1 AUTH_DB_PASSWORD=b1
export DATABASE_URL_APP=postgres://wakeel_app:a1@$H/wakeel DATABASE_URL_AUTH=postgres://wakeel_auth:b1@$H/wakeel
export REDIS_URL=redis://127.0.0.1:6398 MASTER_KEY=$(openssl rand -base64 32) JWT_SECRET=$(openssl rand -hex 32)
export FAKE_PORT=4599 TRUSTED_LLM_ORIGINS=http://127.0.0.1:4599 SEARXNG_URL=http://127.0.0.1:4599 TELEGRAM_API=http://127.0.0.1:4599
export TELEGRAM_BOT_TOKEN=T:secret MCP_REGISTRY=https://registry.test FILES_DIR=$D/files
export OWNER_EMAIL=owner@example.com OWNER_NAME=Owner OWNER_PASSWORD=correct-horse-9
npx tsx db/migrate.ts && npx tsx db/migrate.ts
export TOTP_SECRET=$(npx tsx scripts/create-owner.ts | tail -1)
[ -d .next ] || npx next build >/dev/null
export NODE_OPTIONS="--require $PWD/test/preload.cjs"
node_modules/.bin/next start -p 3098 >$D/web.log 2>&1 &
node --import tsx worker/index.ts >$D/worker.log 2>&1 &
API=http://127.0.0.1:3098 npx tsx test/e2e.ts || { echo '--- web'; tail -20 "$D/web.log"; echo '--- worker'; tail -20 "$D/worker.log"; exit 1; }
if grep -q 'T:secret\|correct-horse\|sk-fake' "$D"/*.log; then echo 'secret found in logs'; exit 1; fi
echo 'no secrets in logs'
