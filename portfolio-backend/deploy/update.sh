#!/bin/bash
# Puts the newest commit on the host. Run it there, inside the project:
#   bash deploy/update.sh
# Then restart the site in the panel. It stops at the first step that fails, and the
# running site goes on with the old code until that restart.
set -euo pipefail
cd "$(dirname "$0")/.."
python="$HOME/apps/portfolio/venv/bin/python"

git pull --ff-only
"$python" -m pip install --quiet --no-cache-dir -r requirements.txt
# This refuses a setting that is missing or unsafe.
"$python" manage.py check --deploy --fail-level WARNING
bash deploy/backup.sh
"$python" manage.py migrate --noinput
"$python" manage.py collectstatic --noinput
echo "Done. Now restart the site in the panel: Web > Sites."
