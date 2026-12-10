# Family Command Center

A full-stack web application for coordinating a household in one place.

> **Status: the backend Core MVP is complete.** Every endpoint in
> [docs/api-endpoints.md](docs/api-endpoints.md) Part 1 is implemented and
> tested — **340 tests passing**, `check --deploy` clean under production
> settings. The frontend is not initialized yet; see
> [Connecting the React frontend](#connecting-the-react-frontend).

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
├── frontend/                # React + Vite app (not yet initialized)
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

The frontend is not initialized yet.

Local URLs:

- API: http://localhost:8000/api
- Django admin: http://localhost:8000/admin
- PostgreSQL: localhost:5433 (mapped from the container's 5432)
- Redis: localhost:6379
- Frontend (once it exists): http://localhost:5173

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

## Connecting the React frontend

The API is ready for a client. Nothing below needs a backend change.

**1. Point Vite at the API.** `frontend/.env`:

```
VITE_API_BASE_URL=http://localhost:8000/api
```

**2. CORS is already enforced** and `http://localhost:5173` is allowed by
`.env`. If you run Vite on another port, add it to `CORS_ALLOWED_ORIGINS`
and restart Django. A request from an unlisted origin gets no
`Access-Control-Allow-Origin` header and the browser blocks it.

**3. Authentication is a token in a header.** There is no cookie and no CSRF
token to manage, which is why `CORS_ALLOW_CREDENTIALS` is `False`.

```js
const api = async (path, { method = "GET", body, token } = {}) =>
  fetch(`${import.meta.env.VITE_API_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Token ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
```

`POST /api/auth/register/` and `/api/auth/login/` both return the same
shape, so one handler covers both:

```json
{ "token": "9944b091...", "user": { "id": 1, "role": "parent", "household": { "id": 1, "name": "The Lawsons" }, "...": "..." } }
```

Store the token, send it as `Authorization: Token <token>` on every
subsequent request, and drop it on `POST /api/auth/logout/` (the server
destroys it, so it is dead immediately).

**4. Expect paginated lists.** Collection endpoints return
`{ count, next, previous, results }`, not a bare array — read `.results`.
`?page=` and `?page_size=` are supported (default 50, max 200). The two
exceptions are `/api/households/{id}/members/` and
`/api/members/{id}/achievements/`, which return plain arrays.

**5. First-run flow.** A new user has `household: null`. Send them to
`POST /api/households/` to create one (they become its first parent) or
`POST /api/households/join/` with an invite code (they join as a child).
Most endpoints return **403** until the user belongs to a household.

**6. Role drives the UI.** `user.role` is `parent` or `child`. Children get
read-only views of the calendar, meal plan and note board, can add and check
off list items, and see **only their own** missions, XP and badges. Hide
what a child cannot do rather than letting them discover it through a 403.

**7. Error shape.** Business errors are
`{ "detail": "...", "code": "machine_readable" }` — switch on `code`, never
on the prose. Field validation uses DRF's default
`{ "field": ["message"] }`. Worth handling explicitly: `insufficient_xp`,
`out_of_stock`, `already_approved`, `self_approval_forbidden`,
`already_in_household`, `own_progress_only`, `location_not_set`.

**8. Polling, not WebSockets.** Suggested intervals are in
[docs/api-endpoints.md](docs/api-endpoints.md#real-time-updates-polling):
30s for the mission board, 60s for the dashboard, 120s for calendar/meals/
lists, 10min for weather. Pause when the tab is hidden and refetch after
every mutation. Note that `ETag`/`If-None-Match` is **not** implemented, so
every poll returns a full body.

## Known gaps

Nothing in Part 1 of the API doc is unimplemented. What remains:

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
- Node.js 20+ (for running the frontend outside Docker)
- Python 3.12+ (for running the backend outside Docker)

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
