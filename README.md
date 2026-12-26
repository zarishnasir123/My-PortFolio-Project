# Portfolio of Zarish Nasir

A developer portfolio with a content management system of its own. The start page is a story told by scrolling, with a desk in 3D. Behind it are a REST API in Django and a dashboard, so the profile, the education, the skills, the projects and their pictures can be changed without touching the code.

![The start page while it talks about a project: a small city grows out of the keyboard of a laptop, and the screen shows TrackPulse](docs/images/story-project.webp)

## How it fits together

```mermaid
flowchart LR
    visitor([Visitor]) -->|reads| next
    owner([Owner]) -->|edits| next
    visitor -->|contact form| api
    next["<b>portfolio-frontend</b><br/>Next.js"] -->|REST| api["<b>portfolio-backend</b><br/>Django REST<br/>Framework"]
    api --> db[(PostgreSQL)]
    api --> media[/Private pictures/]
    api -->|copy of a message| mail([Owner's mailbox])
```

## What is worth a look

**Backend**

- **Closed by default.** Every endpoint needs the administrator unless it opens itself, and a test fails when one is open by mistake. A draft is the same 404 as an address that does not exist.
- **A stolen login gives itself away.** Refresh tokens work once. When a used one comes back, the whole session ends. A token holds an id and no personal data.
- **Rules live in the database as well.** Constraints back up the serializers, and row locks keep two overlapping requests from undoing each other.
- **Uploads are rebuilt.** Every picture is decoded, shrunk and saved again as WebP under a new name, without its metadata.
- **The documentation is tested.** One test calls every documented endpoint and compares the real answer with the OpenAPI schema.

**Frontend**

- **Static pages that renew themselves.** A visitor never waits for the API, even when the free host has put it to sleep. A change in the dashboard is online at once.
- **The story is a bonus, and the page works without it.** The text is ordinary HTML. The 3D scene is loaded after it, and only on a device that can play it. Reduced motion, a screen reader and the keyboard get the same content.
- **The dashboard never shows a token to the browser's scripts**, and a form keeps what was typed, whatever goes wrong.
- **Few packages:** Next.js, React and Three.js with React Three Fiber.

| The path of a request, in a case study | The dashboard |
|---|---|
| ![A line goes from the customer through Django, PostgreSQL and Kafka and back](docs/images/case-study.webp) | ![The list of projects, with their state and their order](docs/images/dashboard.webp) |

## The folders

```text
├── portfolio-backend/     Django REST Framework, PostgreSQL. Its README has the setup and all endpoints
├── portfolio-frontend/    Next.js, React, Three.js: the public site and the dashboard
└── docs/                  how it is built, with diagrams
```

| Document | What it explains |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | The two programs, the path of a request, publishing, messages, pictures, and why it was built like this |
| [Database](docs/DATABASE.md) | Tables, constraints, what happens when something is deleted |
| [Security](docs/SECURITY.md) | Login, tokens, limits, uploads, and what the protection does not do |
| [Frontend](docs/FRONTEND.md) | Pages, cache, the 3D story, the dashboard |
| [Deployment](docs/DEPLOYMENT.md) | How both programs go online for free, with updates, backups and what to do when something is wrong |
| [Backend README](portfolio-backend/README.md) | Setup of the API, email, endpoints |

## Run it on your computer

You need Python 3.13, PostgreSQL and Node.js 22. The commands are for Windows PowerShell.

1. **The API.** Follow [Local setup](portfolio-backend/README.md#local-setup) in the README of the backend. In its `.env`, set `CORS_ALLOWED_ORIGINS=http://localhost:3000`, so that the contact form works. The server reads this file only when it starts, so stop the one from the setup with Ctrl+C. Then, in the folder of the whole project:

   ```powershell
   cd portfolio-backend
   .\.venv\Scripts\Activate.ps1
   python manage.py runserver
   ```

2. **The site**, in a second window:

   ```powershell
   cd portfolio-frontend
   npm install
   Copy-Item .env.example .env.local
   npm run dev
   ```

3. Open `http://localhost:3000`. As long as no project is published, it shows example projects, with a note at the bottom of the page. The dashboard is at `http://localhost:3000/admin`, with the account from `createsuperuser`.

The character at the desk shows the author. Her files are not in this repository, so a copy of it shows the start page without the 3D story.

## Tests

```powershell
cd portfolio-backend
.\.venv\Scripts\Activate.ps1
python manage.py test --parallel 2

cd ..\portfolio-frontend
npm run typecheck
npm run lint
npm test
```

## Rights

The code is here to be read. The texts, the pictures and the character belong to Zarish Nasir.
