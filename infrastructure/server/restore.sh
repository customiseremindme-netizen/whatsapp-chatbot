#!/usr/bin/env bash
# Puts an earlier backup back. Everything saved after that backup is lost.
#   sudo bash infrastructure/server/restore.sh backups/2026-01-31_211700.dump
set -euo pipefail
cd "$(dirname "$0")/../.."
file=${1:-}
[ -f "$file" ] || { echo "Give a backup file. Available:"; ls -1t backups/*.dump; exit 1; }
compose() { docker compose -f docker-compose.prod.yml --env-file .env.production "$@"; }
if [ "${CONFIRM:-}" != restore ]; then
  read -r -p "This replaces all current data with $file. Type restore to continue: " answer
  [ "$answer" = restore ] || { echo "Nothing was changed."; exit 1; }
fi
key() { sed -n 's/^ENCRYPTION_KEY=//p' "$1"; }
settings=${file%.dump}.settings
if [ -f "$settings" ] && [ "$(key "$settings")" != "$(key .env.production)" ]; then
  echo "Stopped: this backup was made with a different ENCRYPTION_KEY."
  echo "Copy that line from $settings into .env.production first."
  exit 1
fi
echo "Saving the current data first."
bash infrastructure/server/backup.sh
compose stop api worker web
compose exec -T postgres pg_restore -U portalflow -d portalflow --clean --if-exists --single-transaction < "$file"
compose up -d --wait --wait-timeout 300
echo "Restored $file"
