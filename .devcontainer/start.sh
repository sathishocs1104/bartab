#!/usr/bin/env bash
# Runs every time the Codespace (re)starts: Docker -> DB -> schema -> app. Log: /tmp/bartab-start.log
cd "$(dirname "$0")/.."
exec > >(tee -a /tmp/bartab-start.log) 2>&1
echo "=== Easy Bar start $(date) ==="
[ -f server/.env ] || cp server/.env.example server/.env

# 1) Docker daemon may still be booting right after the Codespace starts.
for i in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 2; done
docker info >/dev/null 2>&1 || { echo "Docker is not available. Run: docker info"; exit 1; }

# 2) Postgres up and really accepting connections.
for i in 1 2 3; do docker compose up -d db && break; sleep 3; done
for i in $(seq 1 45); do docker exec bartab-db pg_isready -U bartab >/dev/null 2>&1 && break; sleep 2; done
docker exec bartab-db pg_isready -U bartab || { echo "Postgres did not become ready. Run: docker logs bartab-db"; exit 1; }

# 3) Schema + seed, retried (the host port mapping can lag a few seconds behind pg_isready).
ok=0
for i in 1 2 3 4 5 6; do
  if npm -w server run db:push && npm -w server run db:seed; then ok=1; break; fi
  echo "db setup attempt $i failed, retrying..."; sleep 5
done
[ "$ok" = 1 ] || { echo "DB setup failed after retries. See above."; exit 1; }

# 4) App in the background unless it is already running.
if ! curl -fs http://localhost:4100/api/health >/dev/null 2>&1; then
  nohup npm run dev > /tmp/bartab-dev.log 2>&1 &
fi
echo "Easy Bar starting. Ports tab -> 5173 -> Port Visibility: Public. App log: tail -f /tmp/bartab-dev.log"
