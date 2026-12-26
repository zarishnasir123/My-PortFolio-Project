#!/bin/bash
# Puts the newest commit on the host. Run it there, inside the project:
#   bash deploy/update.sh
# Then restart the site in the panel. It stops at the first step that fails.
set -euo pipefail
cd "$(dirname "$0")/.."
python="$HOME/apps/portfolio/venv/bin/python"

# What a step below throws away must never be somebody's own work.
if [ -n "$(git status --porcelain)" ]; then
  echo "Files were changed here by hand, see git status. Nothing was updated." >&2
  exit 1
fi

# The host starts a quiet site again by itself, and then with the code that lies here. So
# until the new one has passed the check, every end of this script brings the old one back,
# with its packages. A closed SSH window is such an end too.
before="$(git rev-parse HEAD)"
bring_back() {
  # A closed window sends its signal twice, and the second one would stop this as well.
  trap '' HUP INT TERM
  # The old files come first, and with them the old .gitignore: what it names stays, such as
  # .env. Then the new files go that a pull has left half way. One that is still open may not
  # let itself be deleted, and that does no harm.
  git reset --quiet --hard "$before"
  git clean -fdq :/ || true
  "$python" -m pip install --quiet --no-cache-dir -r requirements.txt
  echo "Stopped. The old code is back." >&2
}
trap bring_back EXIT
git pull --ff-only
"$python" -m pip install --quiet --no-cache-dir -r requirements.txt
# This refuses a setting that is missing or unsafe.
"$python" manage.py check --deploy --fail-level WARNING
bash deploy/backup.sh
trap - EXIT
"$python" manage.py migrate --noinput
"$python" manage.py collectstatic --noinput
echo "Done. Now restart the site in the panel: Web > Sites."
