#!/usr/bin/env bash
# Gets the newest version of the website and of the programs it runs on, with their
# security updates. Saves a backup first. Your settings and data stay.
#   sudo bash infrastructure/server/update.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
bash infrastructure/server/backup.sh
git pull --ff-only
docker compose -f docker-compose.prod.yml --env-file .env.production pull caddy postgres redis
BUILD_OPTIONS=--pull exec bash install.sh
