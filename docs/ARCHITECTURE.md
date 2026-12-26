# Architecture

The portfolio is made of two programs. **Django** keeps the content and decides who may do what. **Next.js** turns the content into pages, and holds the dashboard in which it is edited.

More about each part: [database](DATABASE.md) · [security](SECURITY.md) · [frontend](FRONTEND.md) · [deployment](DEPLOYMENT.md) · [setup and endpoints of the API](../portfolio-backend/README.md)

## Overview

```mermaid
flowchart TB
    owner([Owner])
    visitor([Visitor])
    mailbox([Owner's mailbox])

    subgraph vercel [Next.js]
        dashboard[Dashboard<br/>made for each request]
        pages[Public pages<br/>static, renewed every hour]
        pictures[Image service<br/>one size per screen]
    end

    subgraph host [Django REST Framework]
        api[REST API]
        db[(PostgreSQL)]
        media[/Pictures<br/>private folder/]
    end

    visitor -->|reads| pages
    visitor -->|sees| pictures
    visitor -->|contact form| api
    owner -->|logs in, edits| dashboard
    pages -->|published content| api
    pictures -->|published pictures| api
    dashboard -->|access token| api
    api --> db
    api --> media
    api -->|copy of a message| mailbox
```

From the browser, only the contact form sends something to Django, and the dashboard loads the profile photo from there. Everything else goes through the server of Next.js, so a visitor never waits for the API, and the tokens of the dashboard never reach a script in a page.

## The folders

```text
.
├── README.md
├── docs/                     this documentation
├── portfolio-backend/
│   ├── config/               settings, environment variables, root URLs
│   ├── apps/
│   │   ├── accounts/         administrator, login, tokens
│   │   ├── profile/          profile and education
│   │   ├── skills/           skills and their categories
│   │   ├── projects/         case studies and screenshots
│   │   └── contact/          messages, and the email about each one
│   ├── common/               what several apps share: errors, limits, images, documentation of the API
│   └── deploy/               scripts for the host: install, update, back up, check
└── portfolio-frontend/
    ├── public/               files that are served as they are: 3D models, pictures, cursors
    └── src/
        ├── app/              the addresses: (site) for visitors, admin for the owner
        ├── components/       what is on the pages, one folder per area
        ├── content/          texts that belong to the design and not to the database
        ├── hooks/            small helpers for React components
        ├── lib/              everything without a user interface: API, dashboard, story, animation
        ├── types/            the shapes of the API's answers
        └── proxy.ts          keeps the login of the dashboard alive
```

## The path of a request through Django

```mermaid
flowchart TB
    subgraph before [Before the view runs]
        direction LR
        request([Request]) --> middleware["<b>Middleware</b><br/>HTTPS, CORS,<br/>CSRF"]
        middleware --> authentication["<b>Authentication</b><br/>whose token<br/>is this?"]
        authentication --> permission["<b>Permission</b><br/>administrator<br/>only"]
        permission --> limit["<b>Limit</b><br/>login, contact<br/>form, schema"]
    end
    subgraph view [In the view]
        direction LR
        serializer["<b>Serializer</b><br/>checks the<br/>values"] --> model["<b>Model</b><br/>publish,<br/>archive"]
        model --> constraint[("<b>PostgreSQL</b><br/>constraints,<br/>row locks")]
        constraint --> answer([JSON])
    end
    before --> view
```

Every step can end the request with an error, and every error under `/api/` is a JSON object. Three rules hold everywhere:

- **Closed by default.** `IsAdminUser` is the default permission. A public view opens itself, and a test calls every address as a visitor and fails when one is open by mistake.
- **Visitors and the owner have separate views**, also for the same data. The public class has no method that writes.
- **Published first, then the filters.** A public list starts from the published projects, before any search runs. So a draft is the same 404 as an address that does not exist.

## A visitor opens a page

The pages are finished files. Django is asked again only when a page is older than an hour, and the visitor does not wait for that either.

```mermaid
sequenceDiagram
    autonumber
    actor V as Visitor
    participant N as Next.js
    participant D as Django
    participant P as PostgreSQL

    V->>N: GET /projects/trackpulse
    N-->>V: the finished page
    opt the page is older than an hour
        N->>D: GET /api/v1/projects/trackpulse/
        D->>P: published projects only
        P-->>D: row, pictures, technologies
        D-->>N: JSON
        N->>N: makes the page anew for the next visitor
    end
    Note over N,D: If Django does not answer, the old page stays.
```

This also hides the biggest weakness of a free host: it stops Django after 30 quiet minutes, and the first request afterwards takes some seconds.

## The owner changes something

```mermaid
sequenceDiagram
    autonumber
    actor O as Owner
    participant N as Next.js
    participant D as Django
    participant P as PostgreSQL

    O->>N: Save and publish
    N->>N: reads the token from a cookie that no script can read
    N->>D: PATCH /api/v1/admin/projects/trackpulse/
    D->>P: locks the row, saves the texts
    D-->>N: 200
    N->>D: POST /api/v1/admin/projects/trackpulse/publish/
    D->>P: locks the row, checks that nothing is missing
    D-->>N: 200, status PUBLISHED
    N->>N: throws the public pages away
    N-->>O: "Published. Everybody can see it now."
    N->>D: reads the content and makes the pages again
```

A project has two states. `publish` checks five texts first: the short and the full description, the problem, the solution, and the owner's own part in it.

```mermaid
stateDiagram-v2
    [*] --> DRAFT: create
    DRAFT --> PUBLISHED: publish
    PUBLISHED --> DRAFT: unpublish
    PUBLISHED --> PUBLISHED: edit, feature on the start page
```

## Somebody writes a message

```mermaid
sequenceDiagram
    autonumber
    participant B as Visitor's browser
    participant D as Django
    participant P as PostgreSQL
    participant M as Mail server

    B->>D: POST /api/v1/contact/
    D->>P: counts: 10 a day per address, 100 a day in all
    D->>D: checks the fields
    D->>P: stores the message as NEW
    D->>M: a copy for the owner
    opt the mail server does not take it
        D->>D: one line in the log, without the message
    end
    D-->>B: 201 "Thank you. Your message has been sent."
```

The message is stored before the email is sent. So a mail server that is down costs only the copy, and the visitor never hears about it. In the inbox a message is `NEW`, `READ` or `ARCHIVED`, and it can be taken out of the archive again.

## A picture from the upload to the screen

```mermaid
flowchart LR
    file([Upload]) --> size{"2 MB or less,<br/>few enough<br/>pixels?"}
    size -->|yes| convert["Decode, turn<br/>upright, shrink,<br/>save as WebP"]
    convert --> row[("Row in<br/>PostgreSQL")]
    size -->|no| refused([400])
    convert -->|not a picture| refused
```

The pixels are counted before anything is decoded. The new file gets a random name, and the metadata of the old one is gone.

```mermaid
flowchart LR
    ask([Request]) --> view{"Published, or the<br/>administrator?"}
    view -->|published| service["Image service<br/>of Next.js"]
    service --> browser([Browser])
    view -->|the administrator| dashboard["Dashboard<br/>as it is stored"]
    dashboard --> browser
    view -->|neither| missing([404])
```

Files and rows cannot share a transaction. So the order is always: new file, row, commit, and only then the old file goes. The worst case is a file that nobody needs, and never a row whose file is gone.

## Decisions

| Decision | Reason |
|---|---|
| Two programs instead of one | Django is good at data and rules, Next.js at pages. Each one can be changed, tested and hosted without the other. |
| One Django project with five apps, no microservices | One person works on it, and it has one database. Each app owns its models, views and tests, so the borders are there without the cost of a network between them. |
| Static pages that are renewed in the background | They are fast, search engines read all of them, and the free host may sleep. |
| JWT for the API, in cookies of the Next.js server | The API stays free of cookies, and a script in a page can never read a token. |
| Rules in PostgreSQL as well as in Python | The API, Django admin and the shell write to the same tables. |
| The counters of the limits are in PostgreSQL | They survive a restart, and every process sees the same number. Redis would be one more server for the same job. |
| The email is sent within the request | A queue would need Celery and a broker. One email per message does not. |
| No package beyond Next.js, React and Three.js with React Three Fiber in the frontend | Everything else is a few lines, and each package is one more thing to update. |
