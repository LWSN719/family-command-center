# Family Command Center

A full-stack web application for coordinating a household in one place.

> **Status: the backend Core MVP is complete.** Every endpoint in
> [docs/api-endpoints.md](docs/api-endpoints.md) Part 1 is implemented and
> tested — **340 tests passing**, `check --deploy` clean under production
> settings.
>
> The frontend is **scaffolding only**: the toolchain, folder structure and
> configuration are in place, and no application code is written. See
> [Frontend](#frontend).

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React + Vite |
| Backend | Python + Django REST Framework |
| Database | PostgreSQL |
| Local dev | Docker + Docker Compose |
| Frontend hosting | AWS Amplify |
| Backend hosting | Amazon EC2 |

## Repository layout

```
family-command-center/
├── backend/
│   ├── config/              # Django settings, URLs, pagination
│   │   ├── settings.py
│   │   └── settings_test.py # Fast settings for the test suite
│   ├── user_app/            # Custom User, auth endpoints, XP leveling
│   ├── household_app/       # Household, members, permissions, scoping base
│   ├── mission_app/         # Missions, their lifecycle, and the expiry sweep
│   ├── xp_app/              # Append-only XP ledger and derived totals
│   ├── reward_app/          # Reward catalog, redemptions, refunds
│   ├── achievement_app/     # Badge catalog and the evaluation engine
│   ├── calendar_app/        # Family calendar and events
│   ├── list_app/            # Shopping and grocery lists
│   ├── meal_app/            # Meal planning
│   ├── note_app/            # Notes and announcements
│   ├── integration_app/     # Weather + holiday proxies, Redis caching
│   ├── Dockerfile
│   └── manage.py
├── deploy/                  # systemd timer + crontab for scheduled jobs
├── frontend/                # React + Vite app (scaffolding only)
│   ├── src/
│   │   ├── assets/          # Images, icons, fonts imported by components
│   │   ├── components/      # Reusable presentational pieces
│   │   ├── context/         # React context providers
│   │   ├── hooks/           # Custom hooks
│   │   ├── layouts/         # Shared page chrome wrapping routes
│   │   ├── pages/           # One component per route
│   │   ├── services/        # The only place that talks to the API
│   │   ├── utils/           # Framework-free helpers
│   │   ├── App.jsx          # Placeholder -- replace to begin
│   │   ├── index.css        # Tailwind entry point
│   │   └── main.jsx         # React entry point
│   ├── Dockerfile.dev
│   ├── eslint.config.js
│   ├── index.html
│   └── vite.config.js
├── docs/
│   └── api-endpoints.md     # REST API surface; ✅ marks what has shipped
├── docker-compose.yml       # PostgreSQL + Redis for local dev
├── .env.example             # Template for local environment variables
├── .gitignore
└── README.md
```

## Getting started

1. Copy the environment template and fill in local values:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL and Redis:
   ```bash
   docker compose up -d
   ```
3. Install backend dependencies and run migrations:
   ```bash
   cd backend
   python -m venv .venv
   .venv/bin/pip install -r requirements.txt
   .venv/bin/python manage.py migrate
   ```
4. Run the API:
   ```bash
   .venv/bin/python manage.py runserver
   ```

For the frontend, see [Frontend](#frontend).

Local URLs:

- API: http://localhost:8000/api
- Django admin: http://localhost:8000/admin
- PostgreSQL: localhost:5433 (mapped from the container's 5432)
- Redis: localhost:6379
- Frontend dev server: http://localhost:5173

## Running the tests

```bash
cd backend
.venv/bin/python manage.py test --settings=config.settings_test
```

`config.settings_test` swaps in a fast password hasher and an in-memory
cache. It needs the PostgreSQL container running, and the database user needs
`CREATEDB`.

The suite includes threaded concurrency tests
(`reward_app/test_concurrency.py`) that run against real PostgreSQL rather
than a wrapped transaction, because `SELECT FOR UPDATE` only does anything
across genuinely concurrent transactions. They were validated by removing the
locks and confirming they fail.

## Scheduled jobs

Missions past their `due_at` are swept into the `expired` state by a
management command. **Nothing runs it automatically — it must be scheduled
on the host**, or missions will stay `assigned` forever.

```bash
# Check what would change, without writing anything:
.venv/bin/python manage.py expire_missions --dry-run
```

Two ready-made options are in `deploy/`:

```bash
# systemd (preferred on EC2) -- runs every 15 minutes, catches up after downtime
sudo cp deploy/fcc-expire-missions.* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now fcc-expire-missions.timer
systemctl list-timers fcc-expire-missions.timer

# or cron
crontab -u fcc deploy/crontab.example
```

Only *open* missions (`assigned`, `rejected`) are swept — work already
completed, approved or settled is left alone, and the sweep is idempotent.

## Production settings

`config/settings_prod.py` is what the EC2 deployment runs. It turns off
`DEBUG`, enforces HTTPS (HSTS, secure cookies, `SECURE_PROXY_SSL_HEADER` for
a TLS-terminating proxy), switches email off the console backend, and
**refuses to boot on a secret key under 50 characters**. It passes
`manage.py check --deploy` with zero issues:

```bash
DJANGO_SETTINGS_MODULE=config.settings_prod \
  .venv/bin/python manage.py check --deploy
```

## Running in Docker

The default `docker compose up -d` starts only PostgreSQL and Redis, which
is what local development needs — Django runs on the host against them.

To run the API in a container too:

```bash
docker compose --profile api up --build
```

That builds `backend/Dockerfile` (non-root, gunicorn, 3 workers), waits for
the database and Redis healthchecks, runs migrations, and serves on
`127.0.0.1:8000`. It overrides `POSTGRES_HOST` to `db` and `REDIS_URL` to
`redis://redis:6379/0`, since inside the compose network the services are
reachable by name rather than through the host port mappings.

## Frontend

The frontend is **scaffolding only** — toolchain, folders and configuration,
with no application code. `src/App.jsx` is a placeholder whose only job is to
prove React and Tailwind work; replace it to begin.

Deliberately **not** set up, so they can be written by hand: API calls,
authentication, routing, pages, components, and any UI design. Axios and
React Router are installed but not wired to anything.

### Starting the dev server

```bash
cd frontend
cp .env.example .env     # first time only
npm install              # first time only
npm run dev              # http://localhost:5173
```

The backend needs to be running separately for the API to answer; see
[Getting started](#getting-started). CORS already allows
`http://localhost:5173`.

| Command | Does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload on :5173 |
| `npm run build` | Production bundle into `dist/` |
| `npm run preview` | Serve the built bundle locally |
| `npm run lint` | ESLint over the project |
| `npm run lint:fix` | ESLint with autofix |

In Docker instead of on the host:

```bash
docker compose --profile frontend up --build
```

### What each folder is for

Everything lives under `frontend/src/`. Each starts empty with a `.gitkeep`
that repeats its purpose; delete that file once you add something.

| Folder | Purpose |
| --- | --- |
| `components/` | Reusable presentational pieces used by more than one page — buttons, cards, form fields, modals. No data fetching here. |
| `pages/` | One component per route (Login, Dashboard, Missions). Compose components and own page-level state. |
| `layouts/` | Shared page chrome wrapping routes: an app shell with nav and header, a bare layout for signed-out pages. |
| `services/` | The only place that talks to the Django API. One module per resource, all on a shared Axios client — so a change to auth headers or error handling happens once. |
| `context/` | React context providers for state many components need: signed-in user, household, theme. |
| `hooks/` | Custom hooks — `useAuth`, `useFetch`, `useLocalStorage`. |
| `assets/` | Images, icons and fonts **imported by components** so Vite fingerprints them. Files in `public/` are served as-is instead. |
| `utils/` | Framework-free helpers: date formatting, XP and level maths, validation. Plain functions, easy to test. |

### What each config file is for

| File | Purpose |
| --- | --- |
| `package.json` | Dependencies and the scripts above. |
| `vite.config.js` | Vite setup: the React plugin, the Tailwind plugin, and a dev server on :5173 bound to all interfaces so it works inside Docker. |
| `eslint.config.js` | ESLint flat config: JS recommended rules plus React Hooks and React Refresh. A second block gives config files Node globals, since they run in Node rather than the browser. |
| `index.html` | The page Vite serves. The React app mounts into `<div id="root">`. |
| `src/main.jsx` | React entry point: mounts `App` and imports `index.css`. |
| `src/index.css` | Tailwind entry point — a single `@import "tailwindcss"`. |
| `src/App.jsx` | Placeholder. Delete it and mount your router here. |
| `.env` | Your local values. **Git-ignored.** |
| `.env.example` | Template to copy. Committed. |
| `Dockerfile.dev` | Development image running the Vite dev server. The frontend deploys to Amplify, which builds from source, so there is no production Dockerfile. |
| `.dockerignore` | Keeps `node_modules`, `dist` and `.env` out of the build context. |

### Environment variables

Vite only exposes variables prefixed `VITE_` to the browser bundle, and
anything exposed ends up in client-side JavaScript — **never put a secret,
API key or password in `frontend/.env`.**

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Base URL of the Django API including `/api`, no trailing slash. Default `http://localhost:8000/api`. |
| `VITE_USE_POLLING` | Set `true` only in Docker, where bind mounts may not deliver file events for hot reload. |

Read them as `import.meta.env.VITE_API_BASE_URL`. Vite reads `.env` from
`frontend/`, not the repository root, so the frontend has its own file
separate from the backend's.

### Notes on the toolchain

- **Tailwind v4** is configured from CSS. There is no `tailwind.config.js`
  and no `postcss.config.js` by default — add design tokens in an `@theme`
  block in `src/index.css`. Most tutorials written for v3 will tell you to
  create a config file; you do not need one.
- **ESLint, not oxlint.** The Vite React template now ships oxlint; this
  project uses ESLint as requested, and the oxlint config was removed.
- **Vite proxying is not configured.** The app calls the API by its absolute
  URL and CORS allows it. If you would rather use same-origin relative paths,
  add a `server.proxy` entry in `vite.config.js`.

### Connecting to the API

Nothing below needs a backend change.

**Signing in has two steps: the household, then the profile.** There is one
login for the whole house. After it, a Netflix-style picker asks who is
using the app, and a four-digit PIN opens that person's profile. Children
never have a username or a password.

```
POST /api/auth/login/            household username + password
  -> { household_session, household, profiles }      nobody is signed in yet
GET  /api/auth/profiles/         X-Household-Session: <session>
POST /api/auth/profiles/7/select/  X-Household-Session + { "pin": "1379" }
  -> { token, user }                                 the ACTIVE PROFILE
```

Two credentials, two headers, and they are not interchangeable:

```js
const api = async (path, { method = "GET", body, token, session } = {}) =>
  fetch(`${import.meta.env.VITE_API_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      // The active profile. Every permission is decided from this.
      ...(token ? { Authorization: `Token ${token}` } : {}),
      // Only proves the household password was entered. Opens the picker,
      // and nothing else -- no other view in the API reads it.
      ...(session ? { "X-Household-Session": session } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
```

Keep only the active profile's token. **Do not keep a parent token around
while a child is using the app** — switching profiles should drop it, which
is what `POST /api/auth/switch-profile/` does server-side. Switching returns
to the picker with the household still unlocked; `POST /api/auth/logout/`
destroys both the token and the household session.

There is no cookie and no CSRF token to manage, which is why
`CORS_ALLOW_CREDENTIALS` is `False`. `X-Household-Session` is listed in
`CORS_ALLOW_HEADERS`.

`POST /api/auth/register/` still returns a token directly — it creates the
household's first parent, and there is nothing yet for a picker to show:

```json
{ "token": "9944b091...", "household_session": "6f1c...", "user": { "id": 1, "role": "parent", "...": "..." } }
```

**Expect paginated lists.** Collection endpoints return
`{ count, next, previous, results }`, not a bare array — read `.results`.
`?page=` and `?page_size=` are supported (default 50, max 200). The
exceptions are `/api/households/{id}/members/` and
`/api/members/{id}/achievements/`, which return plain arrays.

**First-run flow.** A new user has `household: null`. Send them to
`POST /api/households/` to create one (they become its first parent) or
`POST /api/households/join/` with an invite code (they join as a child).
Most endpoints return **403** until the user belongs to a household.

**Role drives the UI.** `user.role` is the **active profile's** role,
`parent` or `child`. Children get
read-only views of the calendar, meal plan and note board, can add and check
off list items, and see **only their own** missions, XP and badges. Hide what
a child cannot do rather than letting them discover it through a 403.

**Error shape.** Business errors are
`{ "detail": "...", "code": "machine_readable" }` — switch on `code`, never
on the prose. Field validation uses DRF's default `{ "field": ["message"] }`.
Worth handling explicitly: `insufficient_xp`, `out_of_stock`,
`already_approved`, `self_approval_forbidden`, `already_in_household`,
`own_progress_only`, `location_not_set`.

**Polling, not WebSockets.** Suggested intervals are in
[docs/api-endpoints.md](docs/api-endpoints.md#real-time-updates-polling):
30s mission board, 60s dashboard, 120s calendar/meals/lists, 10min weather.
Pause when the tab is hidden and refetch after every mutation. `ETag` /
`If-None-Match` is **not** implemented, so every poll transfers a full body.

## Known gaps

**The frontend is scaffolding only** — no pages, components, routing, API
calls or authentication. That is deliberate; the application code is being
written by hand.

On the backend, nothing in Part 1 of the API doc is unimplemented. What
remains:

- **`expire_missions` is not scheduled by default.** The command and the
  systemd/cron units exist, but until you install one, past-due missions
  stay `assigned`. See [Scheduled jobs](#scheduled-jobs).
- **No `ETag`/`If-None-Match`** on list endpoints, so polling always
  transfers a full body. Step 7 of the MVP build order; a bandwidth
  optimization, not a correctness problem.
- **Password change and reset** go through the Django admin. A dedicated
  route needs the current password and is deferred in the API doc.
- **No email is actually sent.** Adding a household member creates the
  account directly and the parent hands over the credentials; there is no
  email invite flow in the MVP.
- **Recurring events and missions** are not supported — each is a single
  dated row. Both are in Part 2.
- **The achievement catalog is fixed in code** (`achievement_app/catalog.py`)
  and seeded by migration. Households cannot define their own badges.
- Monetary allowance and Amazon purchasing are deliberately out of scope.

## Prerequisites

- Docker and Docker Compose
- Node.js 20+ (for running the frontend outside Docker; developed on 24)
- Python 3.12+ (for running the backend outside Docker; developed on 3.14)

## Documentation

- [API endpoints](docs/api-endpoints.md)

## Deployment

- **Frontend:** AWS Amplify, built from `frontend/`. Not built yet.
- **Backend:** Amazon EC2, running the container built from
  `backend/Dockerfile` with `DJANGO_SETTINGS_MODULE=config.settings_prod`,
  behind a TLS-terminating proxy, plus the `expire_missions` timer from
  `deploy/`.

Neither target is live yet, but the backend is deployable: the image builds
and runs non-root, production settings pass `check --deploy` cleanly, and
migrations have been verified to apply from an empty database.
