#!/usr/bin/env bash
# Saves the database and the settings file. The newest 14 backups are kept.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
mkdir -p backups
now() { date -u +%Y-%m-%d_%H%M%S; }
name=backups/$(now)
# Never replace an earlier backup, not even one from the same second.
while [ -e "$name.dump" ]; do sleep 1; name=backups/$(now); done
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  pg_dump -U portalflow -Fc portalflow > "$name.partial"
[ -s "$name.partial" ] || { echo "Backup failed: the file is empty" >&2; exit 1; }
mv "$name.partial" "$name.dump"
# Saved keys can only be read with the ENCRYPTION_KEY from this file.
cp .env.production "$name.settings"
for kind in dump settings; do
  ls -1t backups/*."$kind" | tail -n +15 | xargs -r rm --
done
echo "Backup saved: $PWD/$name.dump"
