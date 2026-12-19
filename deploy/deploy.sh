#!/bin/sh
# Sunucuda çalışır: yedek alır, yeni sürümü kurar, API sağlıklı olana kadar bekler
set -eu
cd "$(dirname "$0")/.."
export COMPOSE_FILE=compose.yaml:compose.prod.yaml

docker compose build
docker compose up -d --wait db
docker compose run --rm -T backup once
docker compose up -d

for _ in $(seq 60); do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$(docker compose ps -q api)" 2>/dev/null || true)
  if [ "$status" = healthy ]; then
    echo 'Yayın tamam.'
    exit 0
  fi
  sleep 2
done

echo 'API sağlıklı duruma gelmedi.' >&2
docker compose logs --tail 50 migrate api >&2
exit 1
