# Family Command Center

A full-stack web application for coordinating a household in one place.

> **Status:** backend in progress. Django + DRF are initialized and the
> **auth, household/member, mission, XP ledger, reward, redemption and
> achievement APIs are implemented and tested** (217 tests). Calendar,
> lists, meals, notes, weather and holidays are specified in
> [docs/api-endpoints.md](docs/api-endpoints.md) but not built. The frontend
> is not initialized yet.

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
│   └── manage.py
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
management command. Run it on a schedule on the API host:

```bash
*/15 * * * * cd /srv/fcc/backend && .venv/bin/python manage.py expire_missions
```

`--dry-run` reports what would change without writing anything.

## Known gaps

- Password change/reset goes through the Django admin for now.
- No calendar, lists, meals, notes, weather or holidays yet; all are
  specified in [docs/api-endpoints.md](docs/api-endpoints.md).
- Monetary allowance and Amazon purchasing are deliberately out of scope.
- `expire_missions` needs to actually be scheduled on the deployment host;
  the command exists but nothing invokes it automatically.

## Prerequisites

- Docker and Docker Compose
- Node.js 20+ (for running the frontend outside Docker)
- Python 3.12+ (for running the backend outside Docker)

## Documentation

- [API endpoints](docs/api-endpoints.md)

## Deployment

- **Frontend:** AWS Amplify, built from `frontend/`.
- **Backend:** Amazon EC2, running the Django/DRF container.

Deployment is not configured yet; both targets are planned, not live.
