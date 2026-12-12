# OpenBarter

**Exchange what you have for what you need.**

OpenBarter is a hyperlocal, peer-to-peer barter marketplace. Members list products they
no longer need, say what they are looking for, send direct exchange requests, coordinate
the handover in real-time chat, and confirm the swap. There are **no monetary
transactions, payments, auctions or cash adjustments**.

![Stack](https://img.shields.io/badge/stack-FastAPI%20%2B%20React%20%2B%20PostgreSQL-175843)
![Tests](https://img.shields.io/badge/tests-31%20backend%20%C2%B7%206%20frontend-175843)

---

## What is implemented

| Area | Capabilities |
| --- | --- |
| Authentication | Registration, Argon2 hashing, JWT access tokens, rotating refresh cookies with reuse detection, logout, email verification, password reset |
| Profiles | Public profiles, avatar upload, bio, city/locality, completed-swap count, ratings |
| Marketplace | Category management, product CRUD, 1–5 validated/optimised images, draft/available/reserved/exchanged/archived/removed lifecycle |
| Discovery | Title/description search, category, condition, city, locality, reference-value range, sorting, pagination — available listings only by default |
| Exchange engine | Direct requests, transactional acceptance with PostgreSQL row locks, automatic reservation, competing-request expiry, rejection, withdrawal, cancellation, disputes |
| Completion | Independent dual confirmation, product lifecycle updates, reviews only after completion |
| Real-time chat | Conversation per request, persisted messages, authenticated WebSockets, typing indicators, read receipts, presence, unread counts, rate limiting, REST fallback |
| Notifications | Persistent notifications, bell unread count, mark read/all, real-time delivery |
| Moderation | Product/user/message/exchange reports, admin report resolution, listing removal, account suspension, audit logging |
| Admin | Dashboard stats, members, listings, categories, exchanges and moderation queue |
| Infrastructure | Docker Compose, Alembic migrations, S3/Azure Blob storage abstraction, health endpoints, GitHub Actions, Azure-ready configuration |

## Quick start (Docker Compose)

Prerequisites: Docker Engine and Docker Compose v2.

```bash
cp .env.example .env
# Edit .env and set a strong SECRET_KEY

docker compose up --build
```

Open:

- **App:** <http://localhost:5173>
- **API:** <http://localhost:8000>
- **Swagger:** <http://localhost:8000/docs>
- **Health:** <http://localhost:8000/health> and `/health/ready`

The backend container waits for PostgreSQL, runs `alembic upgrade head`, seeds demo data
(`SEED_DEMO_DATA=true` by default) and starts the API. The frontend container serves the
built SPA through nginx and proxies `/api`, `/media`, `/ws` and `/health` to the backend.

### Demo accounts (development only)

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@openbarter.dev` | `Admin@OpenBarter123` |
| Member | `aarav@demo.openbarter.dev` | `Demo@12345` |
| Member | `diya@demo.openbarter.dev` | `Demo@12345` |
| Member | `rohan@demo.openbarter.dev` | `Demo@12345` |
| Member | `ananya@demo.openbarter.dev` | `Demo@12345` |

Change or remove these credentials before any shared deployment. `scripts/seed.py`
refuses to run when `ENVIRONMENT=production`.

### Reset local data

```bash
docker compose down -v   # removes PostgreSQL data and uploaded media
docker compose up --build
```

## Local development without Docker

Prerequisites: Python 3.12+, Node 22+, PostgreSQL 16+.

### Backend

```bash
cd backend
cp .env.example .env                  # set DATABASE_URL to your PostgreSQL instance
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
alembic upgrade head
python -m scripts.seed
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite runs at <http://localhost:5173> and proxies `/api`, `/media` and `/ws` to
<http://127.0.0.1:8000>.

### Tests

```bash
# Backend — starts a real PostgreSQL instance through pgserver, runs migrations
# independently of your development database, and exercises PostgreSQL row locks.
cd backend && pytest -q

# Frontend
cd frontend && npm test
cd frontend && npm run build   # type-check + production build
```

## Project structure

```text
OpenBarterV2/
├── backend/
│   ├── app/
│   │   ├── core/            # config, database, security, storage, WS manager, rate limiting
│   │   ├── common/          # dependencies, errors, pagination
│   │   ├── modules/         # auth, users, categories, products, exchanges, chat, ...
│   │   ├── main.py
│   │   └── models.py        # complete SQLAlchemy model registry
│   ├── alembic/             # migrations
│   ├── scripts/seed.py      # demo users, categories, products and images
│   ├── tests/               # 32 pytest tests, including WebSocket + concurrency tests
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/      # design system, layout, marketplace, exchange, chat
│   │   ├── hooks/           # auth, toasts, WebSockets, debounce
│   │   ├── lib/             # axios client, formatting, constants
│   │   ├── pages/           # 23 routed screens
│   │   └── types/
│   ├── nginx.conf
│   └── Dockerfile
├── docs/                    # PRD, architecture, database, API, chat, deployment, dev guide
├── .github/workflows/       # CI and optional image publishing
├── docker-compose.yml
└── .env.example
```

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database and ER diagram](docs/DATABASE.md)
- [API reference](docs/API.md)
- [Chat and WebSocket protocol](docs/CHAT_SYSTEM.md)
- [Deployment guide](docs/DEPLOYMENT.md)
- [Development guide](docs/DEVELOPMENT_GUIDE.md)
- [Implementation progress](DEVELOPMENT_PROGRESS.md)

## Security notes

- Argon2id password hashing; passwords are never logged or returned.
- 15-minute JWT access tokens held in memory by the SPA; refresh tokens are HttpOnly,
  SameSite=Lax cookies, hashed at rest and rotated on every use.
- Refresh-token reuse revokes the whole session family.
- Every private endpoint authenticates and authorises server-side.
- WebSocket connections authenticate via token and validate conversation membership.
- Chat messages are length-limited, rate-limited and rendered as text by React (no HTML
  injection).
- Uploads are validated by MIME type, decoded with Pillow, resized and thumbnailed.
- CORS is origin-restricted; security headers are set on every response.
- Administrative actions are audit-logged.

## Known limitations

- Single-instance WebSocket fan-out (the `ConnectionManager` interface is ready for a
  Redis Pub/Sub implementation).
- No SMTP provider in the MVP: with `DEBUG=true`, verification/reset tokens are returned
  by the API for local testing. Wire an email provider before production.
- Tokens are passed to WebSockets in the query string, a common browser limitation;
  terminate WebSockets over TLS and avoid logging query strings in production.
- No image moderation/automated content scanning; reports and admin review are manual.
- Exchange requests expire via a 15-minute background sweep and on request-list access.
- Reference values are informational only; there is intentionally no payment flow.

## Licence

This project was built as a production-minded MVP. Add your preferred licence before
publishing.
