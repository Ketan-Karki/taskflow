# TaskFlow

A small project management app in the spirit of Trello and Jira: projects, members, and tasks you move across a board. It is built with FastAPI, PostgreSQL and React. Authorization is **policy-based** rather than role-based: every "can this user do this?" question is answered by one policy engine, driven by a YAML file.

**Live demo:** https://taskflow-ezjq.onrender.com (API docs at [/api/docs](https://taskflow-ezjq.onrender.com/api/docs)). It runs on Render's free tier, so after a quiet spell the first request can take up to a minute while the server wakes. The demo accounts below work there too.

To run it locally:

```bash
docker compose up --build    # or: make up
```

To pull the latest `main` and restart on it later, run `make update`. `make status` shows the commit on GitHub, the commit checked out, and the commit each running container was built from, so you can see at a glance whether they match. `make` lists the other commands.

Then open **http://localhost:3000** and sign in with a demo account:

| User | Email | Password | Notes |
| --- | --- | --- | --- |
| Alice | `alice@demo.com` | `Password123` | Owns *Website relaunch* |
| Bob | `bob@demo.com` | `Password123` | Member of *Website relaunch*, owns *Mobile app* |
| Carol | `carol@demo.com` | `Password123` | Member of both |

Alice can't see *Mobile app* at all. Bob can move his own tasks but can't edit Alice's project. Signing in as different users is the quickest way to see the policies at work.

- App: http://localhost:3000
- API docs (Swagger): http://localhost:8000/api/docs (also at http://localhost:3000/api/docs)
- OpenAPI spec: [`docs/openapi.json`](docs/openapi.json)
- Postman collection: [`docs/TaskFlow.postman_collection.json`](docs/TaskFlow.postman_collection.json)

---

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Authorization (PBAC)](#authorization-pbac)
- [Database design](#database-design)
- [API](#api)
- [Technology choices](#technology-choices)
- [Running locally without Docker](#running-locally-without-docker)
- [Environment variables](#environment-variables)
- [Testing and CI](#testing-and-ci)
- [Assumptions](#assumptions)
- [Trade-offs](#trade-offs)
- [What I'd do next](#what-id-do-next)

## Features

**Required**
- JWT authentication: register, login, logout, protected routes, Argon2id password hashing, token validation
- Projects: create, view, update, delete, add and remove members
- Tasks: create, view, update, delete, search, filter by status and priority, paginated lists
- Policy-based access control through a central `authorize(user, action, resource)`
- Dashboard with total/active projects and total/completed/pending tasks
- Client pages: login, registration, dashboard, project list, project details, task details
- Form validation, loading skeletons, empty states, error states and toast feedback
- Clean REST API with consistent envelopes, status codes, validation errors and OpenAPI docs
- Unit tests and API tests, Docker and Docker Compose

**Bonus**
- **Configurable policies** in [`policies.yaml`](backend/app/authz/policies.yaml), validated at start-up
- **Refresh tokens**: rotated on every use, stored hashed, reuse detection revokes the session
- **Drag-and-drop** board for status changes (optimistic, rolled back if a policy refuses)
- **Activity timeline / audit log** per project, written in the same transaction as each change
- **Integration tests** against real PostgreSQL, migrations included
- **GitHub Actions CI**: lint, migration drift check, tests, frontend build, Docker build
- Demo seed data, "assigned to me" view, overdue tracking, sorting

## Architecture

```mermaid
flowchart LR
    Browser -->|"/ (SPA)"| Nginx
    Browser -->|"/api/*"| Nginx
    Nginx -->|proxy| API[FastAPI]
    API --> PG[(PostgreSQL)]

    subgraph API [FastAPI]
      direction TB
      R[Routers<br/>api/v1] --> S[Services]
      S --> A[Policy engine<br/>authz/]
      S --> Repo[Repositories]
      Repo --> A
      A -.reads.-> Y[policies.yaml]
    end
```

The browser only talks to nginx, which serves the React build and proxies `/api` to FastAPI. That keeps everything on one origin, so the refresh-token cookie works without CORS.

The backend has four layers, and each one only calls the layer below it:

| Layer | Folder | Responsibility |
| --- | --- | --- |
| API | `app/api/` | HTTP only: parse input, call a service, wrap the result. No business rules, no permission checks. |
| Services | `app/services/` | Use cases. Load the resource, call `authorize()`, apply business rules, commit. |
| Authorization | `app/authz/` | The policy engine. The only place that decides who may do what. |
| Repositories | `app/repositories/` | SQLAlchemy queries. List queries get their visibility filter from the policy engine. |

Cross-cutting pieces live in `app/core/`: settings (env-driven), logging with a per-request ID, password and token helpers, and the exception types. Services raise `NotFoundError`, `BusinessRuleError` and similar; [`app/api/errors.py`](backend/app/api/errors.py) maps every exception to the same error envelope, so services never deal with HTTP.

```
backend/
  app/
    api/            routers, dependencies, error handlers, request middleware
    authz/          actions.py · conditions.py · engine.py · policies.yaml
    core/           config, logging, security, exceptions
    db/             engine/session, declarative base
    models/         SQLAlchemy models
    repositories/   queries
    schemas/        Pydantic request/response models
    services/       use cases
    scripts/seed.py demo data
  alembic/          migrations
  tests/unit/       policy engine tests (no DB)
  tests/api/        HTTP tests against PostgreSQL
frontend/
  src/api/          fetch client, endpoints, React Query hooks
  src/auth/         session handling
  src/components/   UI primitives, layout, modal, toasts
  src/features/     task board, task form, filters, project form
  src/pages/        one file per route
```

## Authorization (PBAC)

RBAC was off the table, so permissions are **policies over attributes and relationships**: who you are relative to the resource (owner, member, creator, assignee) and the state the resource is in.

### How it fits together

1. **Conditions** ([`conditions.py`](backend/app/authz/conditions.py)) are small named predicates such as `actor_is_project_owner`, `actor_is_task_assignee` or `task_status_is_todo`. Each has a human-readable failure message, and optionally a SQL form.
2. **Policies** ([`policies.yaml`](backend/app/authz/policies.yaml)) map each action to a rule built from conditions with `all`, `any` and `not`. There is no code in the YAML.
3. **The engine** ([`engine.py`](backend/app/authz/engine.py)) evaluates rules. Services call it in one line:

```python
authorize(self.user, Action.TASK_DELETE, task)  # raises if denied
```

The policies that the assignment requires:

```yaml
task:update:
  rule:
    all:
      - actor_is_project_member
      - any: [actor_is_task_creator, actor_is_task_assignee]

task:delete:
  rule:
    all: [actor_is_project_owner, task_status_is_todo]

task:complete:
  rule:
    all: [task_has_assignee, task_required_fields_complete]
  deny: { status: 422, code: TASK_NOT_COMPLETABLE }
```

| Policy | Rule |
| --- | --- |
| `project:view` | `actor_is_project_member` (non-members get 404) |
| `project:update`, `project:delete` | `actor_is_project_owner` |
| `project:manage_members` | `actor_is_project_owner` |
| `task:view` | `actor_is_project_member` (404) |
| `task:create` | `actor_is_project_member` |
| `task:update` | member **and** (creator **or** assignee) |
| `task:delete` | owner **and** status is Todo |
| `task:complete` | has assignee **and** required fields filled (422) |

### Details worth calling out

- **List queries use the same policies.** You can't filter a paginated list by calling `authorize()` on each row without breaking the page sizes and totals. So `scope(user, Action.PROJECT_VIEW, Project)` compiles the rule into a SQL `WHERE` clause using each condition's SQL form. `GET /projects` returns exactly the projects `GET /projects/{id}` would allow, in one query. If someone writes a list policy with a condition that has no SQL form, the engine refuses at start-up instead of silently leaking rows.
- **Fail fast, deny by default.** The YAML is validated when the app starts: unknown conditions, unknown operators, unknown actions and actions with no policy all stop the process. An action with no policy is denied.
- **Deny responses are part of the policy.** `project:view` returns 404 so outsiders can't probe IDs. `task:complete` returns 422 because the user is allowed to act and it's the task's data that's incomplete. Everything else is 403, with `details.reason` naming the failed condition so the client can explain it.
- **Completion is checked on the task as it will be saved.** `PATCH {"status": "completed", "assignee_id": 7}` works in one request, and you can't clear a required field on an already-completed task.
- **The UI asks the same engine.** Project and task responses include a `permissions` block (`can_update`, `can_delete`, ...) evaluated by the engine, so the client hides buttons and locks board cards without duplicating any rules.
- **Policies are configurable without code changes.** Pointing `POLICY_FILE` at a different YAML file, for example to let any member delete Todo tasks, needs no code change. There's a test that does exactly that.

## Database design

```mermaid
erDiagram
    users ||--o{ projects : owns
    users ||--o{ project_members : "is member"
    projects ||--o{ project_members : has
    projects ||--o{ tasks : contains
    users ||--o{ tasks : "created_by"
    users |o--o{ tasks : "assignee"
    projects ||--o{ activities : logs
    users ||--o{ refresh_tokens : has

    users { bigint id PK
      varchar email UK
      varchar full_name
      varchar password_hash }
    projects { bigint id PK
      varchar name
      text description
      enum status
      bigint owner_id FK }
    project_members { bigint project_id PK,FK
      bigint user_id PK,FK
      bigint added_by_id FK
      timestamptz joined_at }
    tasks { bigint id PK
      bigint project_id FK
      varchar title
      text description
      enum status
      enum priority
      date due_date
      bigint assignee_id FK
      bigint created_by_id FK
      timestamptz completed_at }
    activities { bigint id PK
      bigint project_id FK
      bigint task_id
      bigint actor_id FK
      varchar verb
      json payload }
    refresh_tokens { bigint id PK
      bigint user_id FK
      char token_hash UK
      varchar family_id
      timestamptz expires_at
      timestamptz revoked_at }
```

- **Membership is a join table with a composite primary key**, so a user can't be added twice. The owner always has a membership row too, which keeps "is a member" a single check.
- **Constraints in the database, not only in code:** `CHECK` on blank names and titles, `CHECK ((status = 'completed') = (completed_at IS NOT NULL))`, native enums for status and priority, and deliberate `ON DELETE` rules. Deleting a project cascades to its members, tasks and activity. Deleting an assignee sets `assignee_id` to null. A user who still owns projects or created tasks can't be deleted (`RESTRICT`).
- **Indexes match the queries:** `(project_id, status)` and `(project_id, priority)` for board filters, `assignee_id` for "my tasks", `project_members.user_id` for the visibility subquery, `(project_id, created_at)` for the timeline, and a `pg_trgm` GIN index so `ILIKE '%term%'` search stays fast as data grows.
- **Activity has no FK to tasks**, so a deleted task's history survives.
- `BIGINT` keys, `timestamptz` everywhere, and a naming convention so constraint names are stable across environments.
- The list endpoints use a constant number of queries regardless of page size (checked while building; the per-project task counts are one grouped query).

Migrations are in [`backend/alembic/versions`](backend/alembic/versions). CI runs `alembic check` to make sure the models and migrations haven't drifted apart.

## API

Base path `/api/v1`. Interactive docs are at `/api/docs`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` | Create an account. Returns an access token and sets the refresh cookie. |
| POST | `/auth/login` | Same response as register |
| POST | `/auth/refresh` | Rotate the refresh cookie and get a new access token |
| POST | `/auth/logout` | Revoke the session and clear the cookie |
| GET | `/auth/me` | Current user |
| GET | `/projects` | Your projects. `?search=&status=&page=&size=` |
| POST | `/projects` | Create (you become owner) |
| GET / PATCH / DELETE | `/projects/{id}` | View (member), update / delete (owner) |
| GET / POST | `/projects/{id}/members` | List members (member), add by email (owner) |
| DELETE | `/projects/{id}/members/{userId}` | Remove member (owner). Their tasks become unassigned. |
| GET | `/projects/{id}/activity` | Activity timeline, paginated |
| GET / POST | `/projects/{id}/tasks` | List with filters, create (member) |
| GET | `/tasks` | Tasks across all your projects, with the same filters |
| GET / PATCH / DELETE | `/tasks/{id}` | View, update (creator/assignee), delete (owner + Todo) |
| GET | `/dashboard/stats` | Counts for the dashboard |

**Task filters:** `status` and `priority` (both repeatable, e.g. `?status=todo&status=in_progress`), `assignee_id`, `unassigned=true`, `overdue=true`, `search` (title and description), and `sort`, which accepts `-created_at`, `created_at`, `due_date`, `-due_date`, `-priority`, `priority` or `-updated_at`. Pagination uses `page` (from 1) and `size` (1 to 100).

**Response shapes:**

```jsonc
// success
{ "data": { ... } }
// paginated
{ "data": [ ... ], "meta": { "page": 1, "size": 20, "total": 42, "pages": 3 } }
// error (every error, including validation and 500s)
{ "error": { "code": "FORBIDDEN", "message": "Only tasks in Todo can be deleted",
             "details": { "action": "task:delete", "reason": "task_status_is_todo" } } }
```

Status codes: `201` create, `204` delete/logout, `401` missing/expired/invalid token, `403` policy denial, `404` missing or not visible, `409` conflicts (duplicate email or member), `422` validation and business rules. Every response carries an `X-Request-ID`, which also appears in the logs.

## Technology choices

| Choice | Why |
| --- | --- |
| **FastAPI** | Typed request/response models drive validation and the OpenAPI docs, and dependency injection keeps auth and the DB session out of handlers. |
| **SQLAlchemy 2 (sync) + Alembic** | Mature, explicit SQL when needed, real migrations. FastAPI runs sync endpoints in a threadpool. Async would add complexity without a real benefit at this scale. |
| **PostgreSQL 16** | Enums, check constraints, `FILTER` aggregates and trigram indexes are all used. Tests run against it too, not SQLite. |
| **Own policy engine (~220 lines)** | I looked at Cerbos, Casbin and Oso. Cerbos runs as a separate service (another container, a network hop per check), and Casbin and Oso bring their own model languages. The requirements fit a small engine that is easy to read, test and explain, and it can compile policies to SQL, which matters most here. |
| **PyJWT + pwdlib (Argon2id)** | Small, maintained, current recommendations. |
| **React + Vite + TypeScript** | No server rendering needed. Vite gives a fast dev loop and a static build nginx can serve. |
| **TanStack Query** | Caching, background refetch, optimistic updates and rollback for the board without hand-written state. |
| **react-hook-form + zod** | Client-side validation that mirrors the API's rules. Server-side field errors map back onto the same fields. |
| **dnd-kit** | Accessible drag-and-drop with keyboard support. |

## Running locally without Docker

You need Python 3.12+, Node 20+ and a PostgreSQL database.

```bash
# API
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql+psycopg://taskflow:taskflow@localhost:5432/taskflow
alembic upgrade head
python -m app.scripts.seed        # optional demo data
uvicorn app.main:app --reload     # http://localhost:8000/api/docs

# Client (second terminal)
cd frontend
npm install
npm run dev                       # http://localhost:5173, proxies /api to :8000
```

## Environment variables

Every variable has a working default for Docker, so a `.env` file is optional. To change something, copy [`.env.example`](.env.example) to `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://taskflow:taskflow@db:5432/taskflow` | SQLAlchemy URL |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `taskflow` | Database container credentials |
| `JWT_SECRET` | dev value | HMAC key for access tokens, minimum 32 characters. **Set this in production.** |
| `ACCESS_TOKEN_TTL_MINUTES` | `15` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Refresh token lifetime |
| `COOKIE_SECURE` | `false` | Set `true` behind HTTPS |
| `CORS_ORIGINS` | `http://localhost:3000,http://localhost:5173` | Comma-separated. Only needed when the client is on another origin. |
| `ENVIRONMENT` | `development` | `development`, `test` or `production` |
| `LOG_LEVEL` / `LOG_JSON` | `INFO` / `false` | `LOG_JSON=true` prints one JSON object per line |
| `POLICY_FILE` | `app/authz/policies.yaml` | Swap in a different policy set |
| `RUN_MIGRATIONS` | `true` | Run `alembic upgrade head` on container start |
| `SEED_DEMO_DATA` | `true` | Load the demo accounts on first start (idempotent) |
| `WEB_PORT` / `API_PORT` | `3000` / `8000` | Host ports |

## Testing and CI

```bash
cd backend
export TEST_DATABASE_URL=postgresql+psycopg://taskflow:taskflow@localhost:5432/taskflow_test
pytest          # 73 tests
ruff check . && ruff format --check .
```

- **Unit tests** ([`tests/unit/test_policies.py`](backend/tests/unit/test_policies.py)) cover every policy, table-driven, with in-memory objects. They also cover the denial responses, configurability, and the start-up validation of broken policy files. No database needed.
- **API tests** ([`tests/api`](backend/tests/api)) run over HTTP against PostgreSQL migrated with Alembic. They cover auth (rotation, reuse detection, expired and forged tokens), each policy end to end, visibility in lists, search/filter/sort/pagination, validation errors, and dashboard numbers. Tables are truncated between tests.
- **Postman**: the collection runs top to bottom against the demo data and asserts the expected status for each call, policy denials included. `npx newman run docs/TaskFlow.postman_collection.json`
- **CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs lint, format check, `alembic check`, pytest against a PostgreSQL service, the TypeScript typecheck and production build, and finally `docker compose build`.

## Assumptions

- **Only the owner manages members.** The brief doesn't say; owner-only is the conservative choice, and it's one line in the YAML to change.
- **"All required task information" means title, description, priority and due date**, plus the assignee, which the brief lists separately. This is configured in one place (`REQUIRED_TASK_FIELDS`).
- **Task updates also require current membership.** A creator removed from the project can no longer edit their old tasks.
- **The project owner can't edit other people's tasks.** The brief limits task updates to the creator and assignee, and I kept that literally. The owner can still delete Todo tasks.
- **Assignees must be project members.** This is a data-integrity rule (422), not a permission.
- **Removing a member unassigns their tasks** in that project, since they can no longer see them.
- **"Active project"** means `status = active`. Projects can be archived from the edit dialog.
- **Pending tasks** means Todo plus In progress.
- **Users are added by email** and must already have an account. Invitations would need email delivery.

## Trade-offs

- **Logout revokes the refresh token, not the access token.** Access tokens are stateless and live 15 minutes. A denylist would need a lookup (Redis) on every request. Short TTLs plus refresh revocation is the usual compromise.
- **Refresh token in an httpOnly cookie, access token in memory.** XSS can't read the long-lived token, and a page reload restores the session through `/auth/refresh`. The cookie is `SameSite=Lax` and scoped to `/api/v1/auth`. A browser-first design like this suits the SPA; a mobile client would read the token from the body instead.
- **Non-members get 404 on projects and tasks**, not 403. That hides whether an ID exists, at the cost of slightly less helpful errors.
- **Offset pagination.** It's simple and gives totals for the UI. Keyset pagination would be the next step for very large boards.
- **Sync SQLAlchemy.** It's simpler to write, read and test. If the API ever spent most of its time waiting on other services, async would be worth revisiting.
- **The board loads up to 100 tasks per project** rather than paginating each column, which is fine for a team board. A very large project would need per-column paging.
- **The activity log is written by the services**, not by DB triggers. That's explicit and easy to test, but code that writes to the DB directly would bypass it.
- **No Redis, WebSockets or email.** Each would add infrastructure for small benefit here. The places they'd plug in are clear: caching the dashboard counts, pushing board updates, sending invitations.

## What I'd do next

- WebSocket or SSE updates so the board refreshes live when teammates move cards
- Invitations by email for people without an account
- Frontend tests (Vitest + Testing Library) and a Playwright smoke test in CI
- Rate limiting on the auth endpoints
- Keyset pagination and per-column board loading for large projects
