#!/bin/bash
# The first installation on Alwaysdata. Run it once on the host, inside the project:
#   bash deploy/setup.sh
# It makes the folders, the virtual environment and a private .env with new keys.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
account="$(whoami)"
root="$HOME/apps/portfolio"

if [ -e .env ]; then
  echo "There is a .env already. Nothing was changed." >&2
  exit 1
fi

mkdir -p "$root/media" "$root/backups"
PYTHON_VERSION=3.13 python -m venv "$root/venv"
new_key() { "$root/venv/bin/python" -c "import secrets; print(secrets.token_urlsafe(50))"; }

# The panel shows the names of the database and of its user. The password is not
# shown while you type it, and it is written into .env only.
read -rp "Database name [${account}_portfolio]: " db_name
read -rp "Database user [${account}_portfolio]: " db_user
read -rsp "Password of that user (letters and digits only): " db_password
echo
# The host's databases can be reached from the internet, and there is no other lock.
if [[ ! "$db_password" =~ ^[A-Za-z0-9]{32,}$ ]]; then
  echo "Use at least 32 letters and digits, made by a program and not by you." >&2
  exit 1
fi

cat > .env <<END
DJANGO_SECRET_KEY=$(new_key)
JWT_SIGNING_KEY=$(new_key)
# Vercel gets the same text, as DASHBOARD_KEY.
DASHBOARD_KEY=$(new_key)
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=${account}.alwaysdata.net
DJANGO_URL_PREFIX=/portfolio
DJANGO_HTTPS=True
# If another site on this hostname sends HSTS too, take its value: the last one wins.
DJANGO_HSTS_SECONDS=86400
DB_NAME=${db_name:-${account}_portfolio}
DB_USER=${db_user:-${account}_portfolio}
DB_PASSWORD='${db_password}'
DB_HOST=postgresql-${account}.alwaysdata.net
DB_PORT=5432
DB_SSLMODE=require
MEDIA_ROOT=${root}/media
# A free account has 256 MB in all. A PNG takes up to 10 bytes per pixel while it is converted.
IMAGE_MAX_PIXELS=4000000
# The host's proxy adds the visitor's address and removes what a visitor sends.
NUM_PROXIES=1
# The address of the frontend, once it is online.
CORS_ALLOWED_ORIGINS=
# Who gets a copy of every message. Empty means nobody.
CONTACT_NOTIFY_EMAIL=
# The host's own mail server. It knows its sites, so no password lies here.
EMAIL_HOST=smtp-${account}.alwaysdata.net
EMAIL_PORT=465
EMAIL_FROM=${account}@alwaysdata.net
END
echo "Written: .env. Two lines in it are for you: CORS_ALLOWED_ORIGINS and CONTACT_NOTIFY_EMAIL."
echo "Then: bash deploy/update.sh"
