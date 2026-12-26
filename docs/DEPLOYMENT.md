# Deployment

Both programs run on free plans: Django at [Alwaysdata](https://www.alwaysdata.com/), Next.js at [Vercel](https://vercel.com/).

```mermaid
flowchart TB
    subgraph home [Your computer]
        avatar["public/avatar<br/>not in Git"]
        code[Code]
        content[Content and pictures]
    end
    github[(GitHub)]
    subgraph vercel [Vercel, Hobby plan]
        next["Next.js<br/>https://NAME.vercel.app"]
    end
    subgraph alwaysdata [Alwaysdata, free plan]
        django["Django<br/>https://ACCOUNT.alwaysdata.net/portfolio"]
        db[(PostgreSQL)]
        media[/Pictures/]
    end

    code -->|git push| github
    github -->|deploy/update.sh| django
    code -->|vercel --prod| next
    avatar -->|vercel --prod| next
    content -->|once, before the first visit| db
    content --> media
    next -->|HTTPS| django
    django --> db
    django --> media
```

Replace `ACCOUNT` and `NAME` everywhere below. On the host everything of the portfolio lies in one folder, next to whatever else the account holds:

```text
~/apps/portfolio/
├── repo/portfolio-backend/   the code, a Git clone, with the private .env
├── venv/                     Python 3.13 and the packages
├── media/                    uploaded pictures, never public
└── backups/                  the last seven copies of the database and the pictures
```

Finish the content at home first: read the texts in the dashboard and publish the projects there. The content moves to the host only once.

## 1. The backend at Alwaysdata

1. **Push the code to GitHub.** The host takes it from there. Before that, run `git ls-files "*.env*"` in the folder of the whole project: it must print the two `.env.example` and nothing else.

2. **Create the database.** It can be reached from the internet, so let a program make its password:

   ```powershell
   python -c "import secrets; print(secrets.token_hex(24))"
   ```

   In the panel, open **Databases > PostgreSQL**. Under *Users*, add `ACCOUNT_portfolio` with this password. Under *Databases*, add `ACCOUNT_portfolio` and give this user full access, and no other user any. Look at the version that the page shows: `pg_dump --version` on the host must not be older, or the backup in the next step fails.

3. **Install the code.** Connect with `ssh ACCOUNT@ssh-ACCOUNT.alwaysdata.net` and run:

   ```bash
   mkdir -p ~/apps/portfolio && cd ~/apps/portfolio
   git clone --filter=blob:none --sparse https://github.com/zarishnasir123/My-PortFolio-Project.git repo
   cd repo && git sparse-checkout set portfolio-backend && cd portfolio-backend
   bash deploy/setup.sh
   nano .env
   ```

   `setup.sh` asks for the database and its password, makes new secret keys and writes all of it into `.env`. Two lines stay empty, and only you can fill them in:

   | Line | What belongs there |
   |---|---|
   | `CORS_ALLOWED_ORIGINS` | `https://NAME.vercel.app`, without a slash at the end. While it is empty, the contact form fails for every visitor. Two addresses are written with a comma and without a space between them, and the link in the emails leads to the first |
   | `CONTACT_NOTIFY_EMAIL` | The address that gets a copy of every message. One address only |

   Save with Ctrl+O and Enter, leave with Ctrl+X, and go on:

   ```bash
   bash deploy/update.sh
   ~/apps/portfolio/venv/bin/python manage.py createsuperuser
   ~/apps/portfolio/venv/bin/python manage.py sendtestemail YOUR_ADDRESS
   ```

   `update.sh` installs the packages, checks the settings, makes a backup, migrates and collects the static files. For the administrator, take the same username as on your own computer, because the content in the next step belongs to it, and a new password that you use nowhere else. The test email may take some minutes or lie in the spam folder. If it never arrives, look whether `EMAIL_FROM` is one of the addresses that the panel shows under **Emails > Addresses**.

4. **Bring the content along.** On your own computer:

   ```powershell
   cd portfolio-backend
   .\.venv\Scripts\Activate.ps1
   python -X utf8 manage.py dumpdata profile skills projects --natural-foreign -o "$env:TEMP\content.json"
   scp "$env:TEMP\content.json" ACCOUNT@ssh-ACCOUNT.alwaysdata.net:apps/portfolio/
   scp -r media/projects ACCOUNT@ssh-ACCOUNT.alwaysdata.net:apps/portfolio/media/
   ```

   The file holds the texts and the list of the pictures. The last line brings the pictures themselves. If there is a folder `media/profile` too, copy it the same way. Then on the host:

   ```bash
   cd ~/apps/portfolio/repo/portfolio-backend
   ~/apps/portfolio/venv/bin/python manage.py loaddata ~/apps/portfolio/content.json && rm ~/apps/portfolio/content.json
   ls ~/apps/portfolio/media/projects | wc -l
   ```

   The last line prints the number of the pictures. The error `null value in column "owner_id"` means that the username is not the one from home, and that nothing was imported. Give the account the right name and load the file again:

   ```bash
   ~/apps/portfolio/venv/bin/python manage.py shell -c "from apps.accounts.models import User; User.objects.update(username='NAME_FROM_HOME')"
   ```

   From now on edit the content in the dashboard of the live site only, because loading the file once more would overwrite it.

5. **Add the site.** In the panel, open **Web > Sites > Add a site**. Leave every option as it is that the table does not name.

   | Field | Value |
   |---|---|
   | Name | `portfolio` |
   | Addresses | `ACCOUNT.alwaysdata.net/portfolio` |
   | Type | Python WSGI |
   | Application path | `apps/portfolio/repo/portfolio-backend/config/wsgi.py` |
   | Working directory | `apps/portfolio/repo/portfolio-backend` |
   | Virtualenv directory | `apps/portfolio/venv` |
   | Python version | 3.13 |
   | Environment variables | none, they are in `.env` |
   | SSL | Force HTTPS |

   Add these lines to the additional uWSGI settings. The first refuses a request over 3 MB before Django sees it. The second lets Django answer without reading a body to its end.

   ```text
   limit-post = 3145728
   post-buffering = 65536
   ```

6. **Check it from your own computer**, in `portfolio-backend`:

   ```powershell
   python deploy/check_live.py https://ACCOUNT.alwaysdata.net/portfolio
   curl.exe -s -D - -o NUL -H "Origin: https://NAME.vercel.app" https://ACCOUNT.alwaysdata.net/portfolio/api/health/ | Select-String "access-control-allow-origin"
   curl.exe -s -H "Content-Type: application/json" -H "X-Forwarded-For: 192.0.2.1" -H "X_Forwarded_For: 192.0.2.2" -d '{\"username\":\"nobody\",\"password\":\"nothing\"}' https://ACCOUNT.alwaysdata.net/portfolio/api/v1/auth/login/
   ```

   - The script ends with `Everything is right.`
   - The second command prints one line with the address of the frontend.
   - The third one is a wrong login with two invented addresses. The log of the site (**Web > Sites > portfolio > Logs**) has to say `Login refused for` and then your own address, the one that `echo $SSH_CLIENT` prints first on the host. An IPv6 address ends with `::/64` there. If it is any other address, `NUM_PROXIES` in `.env` is wrong. Stop there, because strangers could lock you out of the login or get around its limit.
   - In the browser, `https://ACCOUNT.alwaysdata.net/portfolio/api/v1/projects/` shows your published projects, and the address under `cover_image` opens as a picture.

7. **Add two scheduled tasks** under **Advanced > Scheduled tasks**, both of the type *Command* and once a day, for example at 03:10 and 03:30.

   ```text
   bash /home/ACCOUNT/apps/portfolio/repo/portfolio-backend/deploy/backup.sh
   /home/ACCOUNT/apps/portfolio/venv/bin/python /home/ACCOUNT/apps/portfolio/repo/portfolio-backend/manage.py flushexpiredtokens
   ```

## 2. The frontend at Vercel

The files of the character are not in Git. So the site is published from your own computer with the npm package `vercel`, which Vercel makes. The files are public all the same as soon as the site is online: a browser has to load them to show them, so anybody can save them.

1. **Open the account** on vercel.com with **Continue with GitHub** and the plan Hobby. Turn on two-factor authentication. Under **Team Settings > Data Preferences**, switch off the training of AI models, which is on by default on this plan.

2. **Install the program and make the project.** Start in `portfolio-backend`, where the last step on your own computer ended. Before you run `vercel link`, the prompt has to end with `portfolio-frontend`. If it does not, go there first: in any other folder the program could upload the backend with its `.env`. Answer No to every question about a plugin for coding agents, about pulling variables and about connecting the Git repository.

   ```powershell
   npm install --global vercel
   vercel telemetry disable
   vercel login
   vercel project create NAME
   cd ..\portfolio-frontend
   vercel link --project NAME
   ```

3. **Enter two variables** on the page of the project, under **Environment Variables**.

   | Name | Value | Type | Environments |
   |---|---|---|---|
   | `API_BASE_URL` | `https://ACCOUNT.alwaysdata.net/portfolio` | Config | Production and Preview |
   | `DASHBOARD_KEY` | what stands behind `DASHBOARD_KEY=` in `.env` on the host | Secret | Production only |

   The first one has no `/api/v1` and no slash at the end. No other secret of the backend belongs there. A changed variable counts from the next deployment on.

4. **See what would go online**, in `portfolio-frontend`.

   ```powershell
   curl.exe -s https://ACCOUNT.alwaysdata.net/portfolio/api/health/
   $plan = (vercel deploy --dry --json) -join "`n" | ConvertFrom-Json
   $plan.files.path | Select-String "public/avatar|\.env"
   ```

   The first command wakes the API up, because the pages are built from it. The last one may print `avatar-v3.glb`, `home-v3.webp` and `.env.example`, and nothing else.

5. **Publish**, in the same folder.

   ```powershell
   vercel --prod --logs
   ```

   If its log contains `the fallback is used`, the API did not answer, and the site is online without its real content: wake the API up and publish again.

6. **Compare the address** under **Settings > Domains** with `CORS_ALLOWED_ORIGINS` on the host. If the name was taken, the address is another one. Then change the line in `.env` and restart the site at Alwaysdata. The second command of step 1.6 shows whether the new address has arrived.

7. **Try it out**, on a computer and on a phone:

   - Go through the start page to its end and open every case study.
   - Send yourself a message with the contact form. It has to be in the dashboard and in the mailbox.
   - Log in at `https://NAME.vercel.app/admin/login`, then look into the log of the site at Alwaysdata. The newest line has to say `Login from` and your own address. If it is another address, `DASHBOARD_KEY` is not the same on both sides, and strangers could use up your tries.

## Every later update

**The backend:** push to GitHub, then on the host:

```bash
cd ~/apps/portfolio/repo/portfolio-backend && bash deploy/update.sh
```

Restart the site in **Web > Sites** at once and run `check_live.py` again. The running site keeps the old code until the restart.

```mermaid
flowchart LR
    pull[git pull] --> packages[install packages] --> check[check the settings] --> backup[backup]
    backup --> migrate[migrate] --> static[collect static files] --> restart([restart the site<br/>in the panel])
    pull -.->|fails| back([old code and<br/>old packages again])
    packages -.->|fails| back
    check -.->|fails| back
    backup -.->|fails| back
```

The host stops a quiet site after 30 minutes and starts it again with whatever code lies there. That is why the script brings the old code back when a step before the migration fails.

**The frontend:** wake the API up, then run `vercel --prod --logs` in `portfolio-frontend`. If the log contains `the fallback is used`, wake the API up and publish again. A text or a picture that you change in the dashboard needs no update.

**After a change in `.env`**, look whether the new value has arrived. If a restart in the panel keeps the old one, leave the site without requests for 30 minutes. It stops, and the next request starts it with the new file.

**To go back** to an older version of the backend, run this on the host and restart the site:

```bash
cd ~/apps/portfolio/repo/portfolio-backend
git log --oneline -5
git checkout COMMIT
~/apps/portfolio/venv/bin/python -m pip install --no-cache-dir -r requirements.txt
```

Before the next update, run `git checkout main` in the same folder. This does not undo a migration. At Vercel, **Instant Rollback** on the page of the project brings back the version directly before. After that a new version goes online only when you end the rollback there with **Manage**.

## Backup and restore

`deploy/backup.sh` runs every night and before every migration, and keeps the last seven copies. The host also keeps its own copies for three days. All of these are on the same account, so fetch them now and then, best onto a USB stick:

```powershell
New-Item -ItemType Directory -Force "$HOME\portfolio-backups"
scp "ACCOUNT@ssh-ACCOUNT.alwaysdata.net:apps/portfolio/backups/*" "$HOME\portfolio-backups"
```

To restore, create an empty database in the panel, for example `ACCOUNT_restore`, with full access for the same user. Restore into that one first and look at it.

```bash
pg_restore -W --exit-on-error --no-owner --no-privileges -h postgresql-ACCOUNT.alwaysdata.net \
  -U ACCOUNT_portfolio -d ACCOUNT_restore ~/apps/portfolio/backups/TIMESTAMP.dump
tar -xzf ~/apps/portfolio/backups/TIMESTAMP.media.tar.gz -C ~/apps/portfolio/media
```

A backup also brings back the password of that day, and it does not know which logins were ended since then. So do this in the given order: put the new `DB_NAME` and a new `JWT_SIGNING_KEY` into `.env`, set the password again, and only then restart the site. This makes the key, because the command of step 1.2 makes one that is too short:

```bash
~/apps/portfolio/venv/bin/python -c "import secrets; print(secrets.token_urlsafe(50))"
```

And this sets the password:

```bash
cd ~/apps/portfolio/repo/portfolio-backend
~/apps/portfolio/venv/bin/python manage.py changepassword USERNAME
```

After the restart, log in with the new password. If it is refused, the site still runs with the old values: see **After a change in `.env`** above.

## Every three months

- Log in to the panel of Alwaysdata. In the first year it suspends an account after 120 days without a login, and 30 days after that it deletes the account with everything in it.
- Fetch a backup.
- Look at **Usage** at Alwaysdata: 1 GB of disk and 256 MB of memory for the whole account.
- Update the packages that had security releases. GitHub sends an email about them when the Dependabot alerts are on in the settings of the repository.

## When something is wrong

| What you see | Where to look |
|---|---|
| Any error page | **Web > Sites > portfolio > Logs**, or `~/admin/logs/uwsgi/`. A crash is there with its traceback |
| `update.sh` says that files were changed by hand | `git status` names them. Move new files to another folder and take back the other changes with `git restore .`, then start it again |
| `400 Bad request.` everywhere | `DJANGO_ALLOWED_HOSTS` in `.env`. The log names the missing host |
| Pages of another project | The address of the site in the panel has to end with `/portfolio` |
| Swagger or Django admin without colours | `bash deploy/update.sh` collects the files again |
| The site stops or answers slowly | The first request after 30 quiet minutes starts it again. **Usage** shows the memory |
| The build at Vercel stops with `The API answered with status 404` | The database on the host has no profile yet, see step 1.4. Or `API_BASE_URL` is wrong: it ends with `/portfolio` |
| The dashboard cannot reach the API | `API_BASE_URL` in Vercel, then the log of the site |
| The contact form says that the message did not get through | The address of the frontend has to be in `CORS_ALLOWED_ORIGINS`, exactly as in the browser |
| A message without its email | The message is in the dashboard. If its email failed, the log has a line with `Contact form: a message was stored`. Without that line, look in the spam folder |
| The login says that there were too many tries, although the password is right | On the host, in `repo/portfolio-backend`: `~/apps/portfolio/venv/bin/python manage.py shell -c "from django.core.cache import cache; cache.clear()"`. Then compare `DASHBOARD_KEY` on both sides |
| Many lines with `Login refused for` in the log | Somebody is guessing. The limit allows 20 tries an hour from one address, and a long password that you use nowhere else does the rest |
| `Login from` an address that is not yours | Set a new password at once, with the command under "Backup and restore". It ends every open login |
| `A refresh token came back after it was used` in the log | A copy of a login was used, or the connection broke in the wrong second, or somebody logged out while a page was still loading. The login has been ended in each case. If it happens again for no reason, set a new password |
| A picture that you deleted is still online | Vercel keeps its own copies for some hours. On the page of the project: **CDN > Caches > Purge > Source Image > Delete** |
