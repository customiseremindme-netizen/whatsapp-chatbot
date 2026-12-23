#!/usr/bin/env bash
# Gets the newest version. Saves a backup first. Your settings and data stay.
#   sudo bash infrastructure/server/update.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
bash infrastructure/server/backup.sh
git pull --ff-only
exec bash install.sh
