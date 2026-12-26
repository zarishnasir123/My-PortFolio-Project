# Portfolio Backend

REST API and content management backend for a developer portfolio, built with Django REST Framework and PostgreSQL. The owner edits the profile, skills, projects and case studies through the API, so the public site changes without a redeploy.

**API documentation:** `/api/docs/` (Swagger UI), `/api/redoc/` and `/api/schema/` (OpenAPI 3.1).

**More about it:** [the whole project](../README.md) · [architecture](../docs/ARCHITECTURE.md) · [database](../docs/DATABASE.md) · [security](../docs/SECURITY.md) · [deployment](../docs/DEPLOYMENT.md)

```mermaid
flowchart LR
    V[Visitor] --> F[Next.js frontend]
    F -->|published content, contact form| A
    O[Administrator] -->|JWT| A
    subgraph Django REST Framework
        A[Views and permissions] --> S[Serializers and rules]
        S --> M[Models]
    end
    M --> P[(PostgreSQL)]
    A --> I[/Private image folder/]
```

## What is worth a look

- **Closed by default.** Every view needs the administrator unless it opens itself. A test calls every address as a visitor and fails when a new one is open by mistake.
- **Drafts do not exist for visitors.** The public queryset holds published projects only, before any search or filter runs, so a draft is the same 404 as an unknown address. Its screenshots too: a view hands out each picture, and the folder has no public URL.
- **Rules live in the database as well.** Check and unique constraints back up the serializers, and row locks keep two overlapping requests from undoing each other.
- **Uploads are rebuilt.** Every picture is decoded, shrunk and saved again as WebP under a new name, without its metadata.
- **Logins and the contact form are limited** per address, with the counters in PostgreSQL. A request that only looks does not count, so another website cannot lock the owner out.
- **A login has an end.** Each refresh token works once. One that comes back later ends its whole session, a new password ends every older token, and 24 hours after the login only the password helps. A token holds an id and no personal data, and its text is never stored.
- **The documentation is tested.** One test calls every documented endpoint and compares the real answer with the OpenAPI schema.

## Stack

Python 3.13, Django 5.2 LTS, Django REST Framework, SimpleJWT, PostgreSQL 18, Pillow, django-filter, drf-spectacular, WhiteNoise.

## Local setup

The commands are for Windows PowerShell and run in this folder, `portfolio-backend`. If PowerShell says that running scripts is disabled, allow it once for your user: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

1. Create the virtual environment and install the packages.

   ```powershell
   py -3.13 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   ```

2. Create the database. Open `psql` as the `postgres` user and run:

   ```sql
   CREATE ROLE portfolio_user WITH LOGIN CREATEDB PASSWORD 'choose-a-password';
   CREATE DATABASE portfolio_db OWNER portfolio_user;
   ```

   `CREATEDB` lets the test runner create its temporary database.

3. Copy `.env.example` to `.env`, then fill in `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY` and `DB_PASSWORD`. The file shows how to generate the two keys. Use a different value for each. With a key of fewer than 50 characters the server does not start.

   ```powershell
   Copy-Item .env.example .env
   ```

4. Create the tables and the administrator, then start the server. There is no registration endpoint, so the second command is the only way to create an account. A password needs at least 15 characters.

   ```powershell
   python manage.py migrate
   python manage.py createsuperuser
   python manage.py runserver
   ```

5. Open `http://127.0.0.1:8000/admin/`, log in and add the one profile under **Profiles**, with yourself as its owner. The site and the dashboard need it, and this is the only place where it can be made.

6. Check that the API can reach the database, in a second window.

   ```powershell
   curl.exe -i http://127.0.0.1:8000/api/health/
   ```

   The expected answer is `200` with `{"status":"ok","database":"ok"}`.

7. Open the documentation at `http://127.0.0.1:8000/api/docs/`. To try an administrator's endpoint there, log in with `POST /api/v1/auth/login/`, press **Authorize** and paste the `access` token.

Uploaded images are stored in `media/`, next to `manage.py`. Set `MEDIA_ROOT` in `.env` to use another folder. Never make that folder public on a web server, because the views decide who may see an image.

A frontend on another address may call the API from a browser once its origin is in `CORS_ALLOWED_ORIGINS`, for example `http://localhost:3000`. On a host with HTTPS, set `DJANGO_HTTPS=True` as well. `.env.example` explains every variable.

## Email

Every message from the contact form is stored first. When `CONTACT_NOTIFY_EMAIL` in `.env` holds one address, a copy goes there as well, with a button that answers the visitor. A mail server that is down costs only the copy: the message is in the inbox, and the log has a line about it.

With a Gmail account:

1. Turn on 2-Step Verification for the Google account, then make an app password at `https://myaccount.google.com/apppasswords`.
2. Fill in these lines of `.env`. The app password goes in without its spaces.

   ```text
   CONTACT_NOTIFY_EMAIL=you@gmail.com
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_HOST_USER=you@gmail.com
   EMAIL_HOST_PASSWORD='the16letters'
   ```

3. Start the server again and send a test. If it does not arrive, look in the spam folder.

   ```powershell
   python manage.py sendtestemail you@gmail.com
   ```

An app password opens the whole mailbox, so it belongs on your own computer and not on a host. A host usually has a mail server that takes emails from its own sites without a password.

## Tests

```powershell
python manage.py test --parallel 2
```

## Deployment

The backend runs on a free shared host behind an HTTPS proxy, under a URL prefix. The [deployment guide](../docs/DEPLOYMENT.md) describes the installation, updates, backups and how to restore them. `deploy/check_live.py` checks the running site from outside.

## Endpoints

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/health/` | Public | Returns `200` when PostgreSQL answers and `503` when it does not |
| GET | `/api/docs/` | Public | Swagger UI: every endpoint, to read and to try |
| GET | `/api/redoc/` | Public | The same documentation in ReDoc |
| GET | `/api/schema/` | Public | The OpenAPI 3.1 schema as JSON |
| POST | `/api/v1/auth/login/` | Administrator's username and password | Returns an access token (15 minutes) and a refresh token. The session ends 24 hours after this |
| POST | `/api/v1/auth/refresh/` | Refresh token | Returns a new pair and retires the old refresh token. An old one that comes back more than a minute later ends the session |
| POST | `/api/v1/auth/logout/` | Refresh token | Ends the session. The access token still works for its last minutes |
| GET | `/api/v1/auth/me/` | Administrator | Returns the logged-in administrator |
| GET | `/api/v1/profile/` | Public | Returns the profile |
| GET | `/api/v1/profile/photo/` | Public | Returns the profile photo as WebP |
| GET | `/api/v1/education/` | Public | Returns the education records in display order |
| GET | `/api/v1/skills/` | Public | Returns the skills grouped by category |
| GET, PATCH | `/api/v1/admin/profile/` | Administrator | Reads and edits the profile |
| PUT, DELETE | `/api/v1/admin/profile/photo/` | Administrator | Uploads, replaces or removes the photo. The form field is `photo` |
| CRUD | `/api/v1/admin/education/` | Administrator | Manages education records |
| CRUD | `/api/v1/admin/skill-categories/` | Administrator | Manages skill categories. A category with skills cannot be deleted |
| CRUD | `/api/v1/admin/skills/` | Administrator | Manages skills. A skill that a project uses cannot be deleted |
| GET | `/api/v1/projects/` | Public | Returns the published projects as short cards, in pages, with search, order and a filter |
| GET | `/api/v1/projects/featured/` | Public | Returns the projects chosen for the homepage |
| GET | `/api/v1/projects/{slug}/` | Public | Returns the case study of a published project with its screenshots |
| GET | `/api/v1/projects/{slug}/images/{id}/` | Public | Returns a screenshot of a published project as WebP |
| CRUD | `/api/v1/admin/projects/` | Administrator | Manages projects, drafts included |
| POST | `/api/v1/admin/projects/{slug}/publish/` | Administrator | Checks the project and shows it to visitors |
| POST | `/api/v1/admin/projects/{slug}/unpublish/` | Administrator | Turns the project back into a draft and keeps its content |
| POST | `/api/v1/admin/projects/{slug}/images/` | Administrator | Uploads a screenshot. The form fields are `image`, `alt_text`, `caption` and `display_order` |
| GET, PATCH, DELETE | `/api/v1/admin/projects/{slug}/images/{id}/` | Administrator | Shows a screenshot, of a draft too, edits its texts and position as JSON, or removes it |
| POST | `/api/v1/contact/` | Public | Sends a message with `name`, `email`, `subject` and `message` |
| GET | `/api/v1/admin/messages/` | Administrator | Lists the inbox in pages, newest first. `?status=` takes `NEW`, `READ` or `ARCHIVED` |
| GET | `/api/v1/admin/messages/{id}/` | Administrator | Returns one message in full |
| POST | `/api/v1/admin/messages/{id}/mark-read/` | Administrator | Marks a new message as read |
| POST | `/api/v1/admin/messages/{id}/archive/` | Administrator | Archives a message and keeps it |
| POST | `/api/v1/admin/messages/{id}/unarchive/` | Administrator | Takes a message out of the archive. It is new or read again, as before |

The list of projects takes these parameters, alone or together:

| Parameter | Example | Meaning |
|---|---|---|
| `search` | `?search=kafka redis` | Every word has to be found, in the texts of the case study or in the name of a technology |
| `ordering` | `?ordering=-published_at` | `published_at`, `title` or `display_order`. A minus sign turns the order around |
| `featured` | `?featured=true` | Only the featured projects, or with `false` only the others |
| `page`, `page_size` | `?page=2&page_size=20` | 10 projects per page, 50 at most |

The lists of projects, of the administrator's projects and of messages come as an object with `count`, `next`, `previous` and `results`. The other lists are short and come as they are.

Errors are JSON objects. Most have a `detail`, and a form error names each field.

Rate limits: one address may send 10 requests a day to the contact form, try 20 logins an hour, Django admin's login form included, and ask for the schema 60 times an hour, because it is built again for every request. The inbox takes 100 messages in 24 hours. A request over a limit gets `429` with a `Retry-After` header. The counters are kept in PostgreSQL, in a table that `migrate` creates. Behind a proxy, set `NUM_PROXIES` in `.env`.

A dashboard that logs in from its own server would share one address between all its visitors. With the same `DASHBOARD_KEY` on both sides it names the visitor in two headers, `X-Dashboard-Key` and `X-Visitor-Address`, and the limit counts that address.

Uploads are JPEG, PNG or WebP files of at most 2 MB and 12.5 megapixels, sent as `multipart/form-data`. The server saves its own WebP copy without the metadata of the original. The first screenshot in display order is the project's cover. A browser keeps a picture and asks with its `ETag` whether it is still current, so each one is downloaded once.

CRUD means `GET` and `POST` on the address shown, and `GET`, `PUT`, `PATCH` and `DELETE` on the same address followed by `{id}/`, or by `{slug}/` for projects.
