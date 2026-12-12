#!/bin/sh
set -eu

echo "Applying database migrations…"
attempt=1
until alembic upgrade head; do
  if [ "$attempt" -ge 30 ]; then
    echo "Database did not become ready in time." >&2
    exit 1
  fi
  attempt=$((attempt + 1))
  echo "Waiting for PostgreSQL (attempt ${attempt}/30)…"
  sleep 2
done

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  echo "Seeding demo data…"
  python -m scripts.seed
fi

exec uvicorn app.main:app \
  --host 0.0.0.0 \
  --port 8000 \
  --proxy-headers \
  --forwarded-allow-ips='*' \
  --workers "${WEB_CONCURRENCY:-1}"
