# Security

The portfolio has one account that may change something, and an inbox with messages from strangers. This page says how both are protected, and what the protection does not do.

## The layers

```mermaid
flowchart TB
    subgraph browser [Browser]
        cookie[Two cookies that no script can read<br/>HttpOnly, Secure, SameSite=Lax, only for /admin]
        policy[Content-Security-Policy<br/>the dashboard sends nothing elsewhere,<br/>and loads only the pictures of Django from there]
    end
    subgraph next [Server of Next.js]
        proxy[proxy.ts<br/>renews the tokens, leads to the login]
        actions[Pages and server actions<br/>one file adds the token, src/lib/admin/api.ts]
    end
    subgraph django [Django]
        auth[TokenAuthentication<br/>signature, end, account, password unchanged]
        permission[IsAdminUser for every view<br/>that does not open itself]
        limit[Limits per address]
        rules[Serializers]
    end
    database[(PostgreSQL<br/>constraints)]

    cookie --> proxy --> actions --> auth --> permission --> limit --> rules --> database
```

The check in the frontend is for comfort. The lock is Django: it checks every single request, whoever sends it.

## The login

```mermaid
sequenceDiagram
    autonumber
    actor O as Owner
    participant N as Next.js
    participant D as Django

    O->>N: username and password, over HTTPS
    N->>D: POST /api/v1/auth/login/, and for whom it asks
    D->>D: fewer than 20 tries in this hour from that address?
    D->>D: compares the password with its stored hash
    alt it is right, and the account is an active administrator
        D-->>N: access token (15 minutes), refresh token
        N-->>O: both as cookies that no script can read
    else
        D-->>N: 401, always with the same text
        N-->>O: "This username or password is not right."
    end
```

- There is no registration. `manage.py createsuperuser` on the server is the only way to an account, and a new password has at least 15 characters.
- Django admin has a login of its own, and both count together for the same limit.
- Online every login of the dashboard comes from the server of Next.js. Counted by that address, twenty wrong passwords of a stranger would lock the owner out. So that server names the visitor in a header, and `DASHBOARD_KEY`, a secret that only the two servers know, proves that it is that server.
- Each login and each wrong password is a line in the log, with the address and never with the name: some people type their password into the wrong field.

## What is in a token

```json
{
  "token_type": "access",
  "exp": 1798300800,
  "iat": 1798299900,
  "jti": "5f0c1f2f3c8e4b0f9f0d6f7a8b9c0d1e",
  "user_id": "1",
  "fingerprint": "9c1e…"
}
```

The middle part of a token is only encoded, so whoever has a token can read it. That is why it holds an id and no personal data. The `fingerprint` is Django's own `get_session_auth_hash()`: a keyed hash that changes with every new password and tells nobody anything about it. After a new password, every older token is refused.

## Rotation, and what happens to a stolen token

A refresh token works once. Each exchange returns a new pair and blocks the old token. When a used token comes back, somebody has a copy:

```mermaid
sequenceDiagram
    autonumber
    participant T as Thief
    participant O as Owner's dashboard
    participant D as Django

    Note over T,O: Both have refresh token A.
    T->>D: refresh with A
    D->>D: blocks A
    D-->>T: new pair with B
    O->>D: refresh with A, more than a minute later
    D->>D: A was used already, so the whole session ends: B is blocked too
    D-->>O: 401
    T->>D: refresh with B
    D-->>T: 401
    O->>D: logs in with the password
    D-->>O: a new session
```

Nobody can tell which of the two is the owner. But only the owner has the password for a new session.

| Rule | Value |
|---|---|
| An access token works for | 15 minutes, and never longer than its session |
| A session ends | 24 hours after its login, however often it was renewed |
| The same token within one minute | Only refused, because two tabs of the dashboard may send it at the same moment |
| What is stored about a refresh token | Its id, its user and its end. The text is never written down, so a copy of the database lets nobody in |
| After the logout | The refresh token is blocked at once, also a newer one that a page fetched in the same moment. The access token ends within 15 minutes |
| A new password | Ends every session at once |

## Limits

| What | Limit | Counted by |
|---|---|---|
| Login, Django admin included | 20 an hour | address |
| Contact form | 10 a day | address |
| Inbox | 100 messages in 24 hours | everybody together |
| Schema of the API | 60 an hour | address |

- An IPv6 address counts by its network, because a provider gives every customer a whole one.
- `X-Forwarded-For` is text that a client can write. Django believes only as many entries as there are real proxies (`NUM_PROXIES`), and only if they are addresses.
- Only a request that the view would read counts. So a page on another site cannot use up the owner's tries by making the browser send something.
- The counters are in PostgreSQL. They survive a restart, and all processes see the same number.

## Uploads

The name and the type of a file come from the client and prove nothing. Django decodes every picture and saves its own WebP copy under a random name. The metadata, such as the place where a photo was taken, is gone afterwards. The pixels are counted before anything is decoded, because a file of a few kilobytes can fill the memory. The folder has no public address: a view hands out each picture and decides who may see it.

## The contact form

- It takes four texts with a limit each, as JSON. A hidden field catches simple bots, and they get the same answer as everybody else.
- The answer says nothing about the stored message, not even its id.
- No part of a message goes into a log, not even when PostgreSQL refuses it and quotes the whole row in its error.
- The email is built so that a visitor cannot add a header, a second recipient or a false link to the dashboard. The visitor is never its sender, only the address for the answer.

## In the browser

| Header | What it does |
|---|---|
| `Content-Security-Policy` | No page can be put into a frame. The dashboard loads nothing from another site except the pictures of Django, and sends nothing to one |
| `Cache-Control: private, no-store` on the dashboard | After the logout, Back shows nothing |
| `X-Robots-Tag: noindex` on the dashboard | Search engines leave it out |
| `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` | No guessing of file types, short referrers, no camera, microphone or location |

CORS names the sites whose pages may call the API from a browser. It is a rule for browsers and no lock. The permissions decide who gets what.

## Settings that refuse to be wrong

The server does not start with a key of fewer than 50 characters, with a switch that is neither `True` nor `False`, with an origin that no browser would send, or with HTTPS on and no proxy named. All of these would work and be unsafe, and nobody would notice. No secret is in the code or in Git: they come from the environment, and `.env.example` explains each one.

## What this does not do

- There is no second factor. The password is the only lock, so it has to be long and used nowhere else.
- An access token that was stolen works until it ends, 15 minutes at most. A new password ends it at once.
- The limits count by address. Somebody with many addresses has many tries, and the length of the password is the answer to that.
- Whoever gets into the server itself can read its `.env` and its database.

## How it is tested

Every rule of Django on this page has a test in `portfolio-backend`. One test calls every address of the API as a visitor and expects a refusal, except for a short list of public ones. A new endpoint is part of that check without anybody thinking of it.

Found a hole? Please do not open a public issue. Write through the contact form of the site instead.
