#!/bin/bash
# Saves the database and the uploaded pictures, and keeps the last seven copies.
# The host runs it every night (Advanced > Scheduled tasks), and update.sh before every
# migration. Copy a backup to your own computer now and then: these are on the same disk.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
set -a
source .env
set +a

folder="$HOME/apps/portfolio/backups"
name="$folder/$(date +%Y%m%d-%H%M%S)"
# Half a copy helps nobody, and it would count as one of the seven below.
trap 'rm -f "$name.dump"' EXIT
# pg_dump reads the password from the environment, so no other process sees it. The
# counters of the limits stay out: they hold the addresses of visitors.
PGPASSWORD="$DB_PASSWORD" PGSSLMODE="$DB_SSLMODE" pg_dump --format=custom \
  --exclude-table-data=django_cache \
  --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" --file="$name.dump" "$DB_NAME"
# From here on the copy of the database is a good one, and it stays.
trap 'rm -f "$name.media.tar.gz"' EXIT
tar -czf "$name.media.tar.gz" -C "$MEDIA_ROOT" .
trap - EXIT

for kind in dump media.tar.gz; do
  ls -1 "$folder"/*."$kind" | head -n -7 | xargs -r rm --
done
echo "Backup: $name"
