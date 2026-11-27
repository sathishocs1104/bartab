#!/usr/bin/env bash
# Runs every time the Codespace (re)starts: DB up -> schema -> app. So "Restart codespace" is the only manual step.
cd "$(dirname "$0")/.."
[ -f server/.env ] || cp server/.env.example server/.env

docker compose up -d db
for i in $(seq 1 30); do                       # wait until Postgres actually accepts connections
  docker exec bartab-db pg_isready -U bartab >/dev/null 2>&1 && break
  sleep 2
done

npm -w server run db:push && npm -w server run db:seed

# Start the app in the background (log: /tmp/bartab-dev.log) unless it is already running.
if ! curl -fs http://localhost:4100/api/health >/dev/null 2>&1; then
  nohup npm run dev > /tmp/bartab-dev.log 2>&1 &
fi
echo "BarTab starting. Open the Ports tab -> 5173 -> Port Visibility: Public. Logs: tail -f /tmp/bartab-dev.log"
