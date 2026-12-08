# Family Command Center

A full-stack web application for coordinating a household in one place.

> **Status:** project scaffold only. No dependencies installed, no Django or
> React project initialized, and no application functionality implemented yet.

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
├── backend/                 # Django project + DRF API (not yet initialized)
├── frontend/                # React + Vite app (not yet initialized)
├── docs/
│   └── api-endpoints.md     # Planned REST API surface
├── .env.example             # Template for local environment variables
├── .gitignore
└── README.md
```

## Getting started

Nothing is installed yet. When the project is scaffolded for real, the flow
will be:

1. Copy the environment template and fill in local values:
   ```bash
   cp .env.example .env
   ```
2. Initialize the backend (Django + DRF) inside `backend/`.
3. Initialize the frontend (React + Vite) inside `frontend/`.
4. Add `docker-compose.yml` to run the web, api, and PostgreSQL services.
5. Bring the stack up:
   ```bash
   docker compose up --build
   ```

Expected local URLs once running:

- Frontend: http://localhost:5173
- API: http://localhost:8000/api
- PostgreSQL: localhost:5432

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
