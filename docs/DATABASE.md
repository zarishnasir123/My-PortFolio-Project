# Database

PostgreSQL 18. The models are in `portfolio-backend/apps/*/models.py`, and Django's migrations make the tables from them.

## Tables

```mermaid
erDiagram
    USER ||--o| PROFILE : "owns"
    PROFILE ||--o{ EDUCATION : "lists"
    SKILL_CATEGORY ||--o{ SKILL : "groups"
    SKILL ||--o{ PROJECT_SKILL : "is used in"
    PROJECT ||--o{ PROJECT_SKILL : "uses"
    PROJECT ||--o{ PROJECT_IMAGE : "shows"

    USER {
        bigint id PK
        varchar username UK
        varchar password "only its hash"
        boolean is_staff "may use the API"
    }
    PROFILE {
        bigint id PK
        bigint owner_id FK, UK
        varchar full_name
        varchar professional_title
        varchar short_bio
        text introduction
        varchar email "public, may be empty"
        varchar location
        varchar github_url
        varchar linkedin_url
        varchar profile_image "name of the file"
        boolean open_to_work
    }
    EDUCATION {
        bigint id PK
        bigint profile_id FK
        varchar institution
        varchar degree
        varchar field_of_study
        smallint start_year
        smallint end_year
        numeric cgpa "may be empty"
        numeric cgpa_scale
        text description
        smallint display_order
    }
    SKILL_CATEGORY {
        bigint id PK
        varchar name UK
        smallint display_order
    }
    SKILL {
        bigint id PK
        bigint category_id FK
        varchar name
        varchar description
        smallint display_order
    }
    PROJECT_SKILL {
        bigint id PK
        bigint project_id FK
        bigint skill_id FK
    }
    PROJECT {
        bigint id PK
        varchar title
        varchar slug UK "its address"
        varchar short_description
        text full_description
        text problem_statement
        text solution
        text architecture
        text key_features
        text technical_challenges
        text personal_contributions
        varchar github_url
        varchar live_url
        varchar api_docs_url
        varchar status "DRAFT or PUBLISHED"
        boolean is_featured
        smallint display_order
        timestamptz published_at
    }
    PROJECT_IMAGE {
        bigint id PK
        bigint project_id FK
        varchar image "name of the file"
        varchar caption
        varchar alt_text
        smallint display_order
    }
    CONTACT_MESSAGE {
        bigint id PK
        varchar name
        varchar email
        varchar subject
        text message
        varchar status "NEW, READ or ARCHIVED"
        timestamptz created_at
        timestamptz read_at
        timestamptz archived_at
    }
```

`PROFILE`, `SKILL` and `PROJECT` also have `created_at` and `updated_at`, and `PROJECT_IMAGE` has `created_at`. A contact message belongs to nobody, so it has no line to another table.

Django and the libraries bring tables of their own. Three of them matter here:

| Table | What it holds |
|---|---|
| `token_blacklist_outstandingtoken` | One row for each refresh token: its id, its user and when it ends. Its text is never stored |
| `token_blacklist_blacklistedtoken` | The refresh tokens that were used or logged out |
| `django_cache` | The counters of the limits. A backup leaves its rows out, because they contain the addresses of visitors |

## Rules that PostgreSQL enforces

The serializers check the same rules first, so that a client gets a clear answer. The constraints are there for every other way into the tables, and for two requests at the same moment.

| Rule | Constraint |
|---|---|
| There is one profile | `profile_single_row`, a unique index on a constant |
| An education does not end before it starts | `education_end_not_before_start` |
| A CGPA is between 0 and its scale | `education_cgpa_within_scale` |
| A category holds a skill once, "PostgreSQL" and "postgresql" being the same | `skill_unique_name_in_category` |
| A project names a technology once | `project_skill_unique_pair` |
| A status is one of the known ones | `project_status_valid`, `contact_message_dates_match_status` |
| A published project has a date | `project_published_has_date` |
| Only a published project is featured | `project_featured_must_be_published` |
| The dates of a message fit its status | `contact_message_dates_match_status` |

Some rules are in Python only, such as the length of a message and the form of a link. Two of them are worth knowing. A project needs five texts before it is published, because that is an editorial choice that may change. And a slug may not be `featured` or `new`, because those are addresses of their own.

## What happens when something is deleted

| Deleted | Effect |
|---|---|
| A project | Its pictures, their files and its links to technologies go with it. The skills stay |
| A skill that a project uses | Refused with 409, and the answer names the projects |
| A category that has skills | Refused with 409 |
| The account of the administrator | Refused while a profile belongs to it |
| A message | Not possible through the API. The archive keeps it |

A plain many-to-many field would remove a deleted skill from every project without a word. That is why `PROJECT_SKILL` is a model of its own.

## The states of a message

```mermaid
stateDiagram-v2
    [*] --> NEW: contact form
    NEW --> READ: mark as read
    NEW --> ARCHIVED: archive
    READ --> ARCHIVED: archive
    ARCHIVED --> READ: unarchive, when it had been read
    ARCHIVED --> NEW: unarchive, when it had not
```

`read_at` survives the archive. So a message that comes out of it is what it was before. An action that arrives twice, or too late, changes nothing and still answers 200.

## Two requests at the same moment

Each action reads a row and saves it afterwards. Without a lock, the second request would work on an old copy, and an edit could bring back a project that was unpublished a moment ago.

```mermaid
sequenceDiagram
    autonumber
    participant A as Edit
    participant P as PostgreSQL
    participant B as Unpublish

    A->>P: SELECT … FOR UPDATE
    P-->>A: the row, locked
    B->>P: SELECT … FOR UPDATE
    Note over P,B: waits
    A->>P: UPDATE, COMMIT
    P-->>B: the row with the new texts, locked
    B->>P: UPDATE, COMMIT
```

The tests run such pairs of requests in real transactions.
