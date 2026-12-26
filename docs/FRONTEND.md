# Frontend

`portfolio-frontend/` is a Next.js project with TypeScript and plain CSS Modules. It has two parts: the public site, and the dashboard in which the owner edits it.

## The addresses

```mermaid
flowchart TB
    root[src/app/layout.tsx<br/>fonts, colours, the question whether the story plays]
    root --> site["(site)/layout.tsx<br/>loader, header, footer"]
    root --> admin[admin/layout.tsx]

    site --> home["/<br/>the story"]
    site --> project["/projects/[slug]<br/>a case study"]

    admin --> login["/admin/login"]
    admin --> inside["(dashboard)/layout.tsx<br/>menu, number of new messages"]
    inside --> overview["/admin<br/>overview"]
    inside --> projects["/admin/projects"]
    inside --> messages["/admin/messages"]
    inside --> others["/admin/profile<br/>/admin/skills<br/>/admin/education"]
```

| Kind of page | How it is made | Why |
|---|---|---|
| Start page and case studies | Static files. Each one is renewed in the background when it is older than an hour, and at once after a change in the dashboard | They are fast, search engines read all of them, and Django may sleep |
| Dashboard | The frame is static, the content is made for each request | It shows what is in the database right now, drafts included |
| Pictures | Django's WebP copy, made smaller for each screen by the image service of Next.js | A phone does not load the picture of a large screen |

Server or static was a choice for each page, and not one for the whole site. `src/lib/api/cache.ts` is the only place that knows it.

## When the API does not answer

```mermaid
flowchart TB
    ask[A page needs its content] --> fresh{Younger than an hour?}
    fresh -->|yes| show([Show it])
    fresh -->|no| django{Does Django answer?}
    django -->|yes| new([Show the old page now,<br/>the new one from the next visit on])
    django -->|no| kind{Where does this run?}
    kind -->|on the live site| old([Keep the last good page])
    kind -->|during a build| fallback([src/content/fallback.ts,<br/>and ask again after a minute])
    kind -->|next dev| example([src/content/preview.json,<br/>with a note at the bottom of the page])
```

The example content is for development only. A production build never contains it.

## The story on the start page

The start page is a story told by scrolling. A desk in 3D stays in the window while the sections go by: home, about, projects, skills, journey, how I build, contact. The text is ordinary HTML from the server, and the 3D scene lies behind it. So search engines, screen readers and the keyboard get the same page as everybody else.

**Not every device plays it.** Without the story, the sections stand below each other, with the same texts and pictures.

```mermaid
flowchart TB
    start([Page opens]) --> motion{"Reduced motion, a very low window,<br/>a weak device or a data saver?"}
    motion -->|no| calm["Text first. The scene is loaded<br/>once the page is calm"]
    calm --> card{"Graphics card for WebGL 2,<br/>and all files there?"}
    card -->|yes| play([The story plays])
    motion -->|yes| plain([Page without the story])
    card -->|no| plain
```

**How it moves.** Everything that happens in each frame happens outside React, because React would be too slow for that. React only hears when the story gets to another stop.

```mermaid
flowchart LR
    scroll[Scroll position] --> timeline[timeline.ts<br/>which stop, and how far to the next]
    timeline --> spring[spring.ts<br/>follows softly]
    spring --> engine[engine.ts]
    script[script.ts<br/>one still picture per stop:<br/>camera, laptop, books, character] --> engine
    engine --> texts[Texts<br/>three numbers for the stylesheets]
    engine --> camera[pointCamera.ts]
    engine --> actors[Actors<br/>desk, laptop, character, books,<br/>notebook, plane, worlds of the projects]
    camera --> frame([One frame])
    actors --> frame
    texts --> frame
```

| File in `src/` | What it does |
|---|---|
| `lib/story/script.ts` | The whole story as a list of still pictures. Whatever is between two of them is mixed from both |
| `lib/story/engine.ts` | Turns the scroll position into a place in the story, and calls everybody who draws |
| `lib/story/device.ts` | Decides whether this device plays the story |
| `components/story/stage/` | The scene: one file per actor, each with an `update()` for every frame |
| `components/story/LaptopScreen.tsx` | The screen of the laptop is HTML, laid over the 3D model. So it is as sharp as the text |
| `components/avatar/` | Where the character looks, how she blinks, and the springs of head and eyes |

The light on the desk was calculated once in Blender and is painted into the pictures. That is why the scene has no lamps to calculate in the browser and also runs on a phone.

**The character is not in this repository.** She shows the author, so her files in `public/avatar/` stay out of Git. A copy of this repository therefore shows the start page without the story, and with a missing picture on the first screen.

## The dashboard

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant X as proxy.ts
    participant A as Page or action
    participant D as Django

    B->>X: any address under /admin
    alt the access token is good for another 30 seconds
        X->>A: go on
    else it is not, and there is a refresh token
        X->>D: exchange it
        D-->>X: new pair
        X->>A: go on, with the new cookies
    else there is none
        X-->>B: to the login page
    end
    A->>D: request with the access token
    D-->>A: JSON, or 401 when the session has ended
    A-->>B: the page
```

- `src/lib/admin/api.ts` is the one place that adds the token. Nothing in the browser ever sees it.
- `src/lib/admin/change.ts` runs every change of the public content. After a good one it throws the public pages away and has them made again at once.
- A form keeps what was typed, whatever goes wrong: a wrong field, a session that has ended, or no connection.
- Next.js remembers which refresh token it has just exchanged. So two requests that come together get the same new pair, because Django takes each token only once.

## Rules for the code

- A component is a Server Component unless it needs the browser. `"use client"` stands only where something moves, listens or holds a state.
- One CSS Module per component. Colours, sizes and fonts are variables in `src/app/globals.css`.
- Texts that change belong in the database. Texts that belong to the design are in `src/content/`.
- What can be calculated without a browser has a unit test beside it: `*.test.ts`, run by Node's own test runner.
- Files in `/avatar/`, `/story/` and `/cursor/` stay in a browser for a day. A changed file gets a new name.

```powershell
npm run dev         # http://localhost:3000
npm run typecheck
npm run lint
npm test
npm run build
```
