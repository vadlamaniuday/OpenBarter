# OpenBarter — Development Guide

## 1. Prerequisites

| Tool | Version |
| --- | --- |
| Python | 3.12+ |
| Node.js | 22+ |
| PostgreSQL | 16+ (Docker or local) |
| Docker | Engine + Compose v2 (recommended) |

## 2. First run

### Docker (fastest)

```bash
cp .env.example .env   # set SECRET_KEY
docker compose up --build
```

### Native

```bash
# Database
createdb openbarter
# or: docker run -d --name openbarter-db -e POSTGRES_USER=openbarter \
#      -e POSTGRES_PASSWORD=openbarter -e POSTGRES_DB=openbarter \
#      -p 5432:5432 postgres:16-alpine

cd backend
cp .env.example .env   # adjust DATABASE_URL to localhost
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
alembic upgrade head
python -m scripts.seed
uvicorn app.main:app --reload --port 8000
```

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api`, `/media` and `/ws` to `127.0.0.1:8000`.

## 3. Environment configuration

All settings live in `backend/app/core/config.py` (pydantic-settings). See
`.env.example`, `backend/.env.example` and the table in
[DEPLOYMENT.md](DEPLOYMENT.md). Notable behaviours:

- `DEBUG=true` returns email verification and password reset tokens in API responses,
  because no SMTP provider is configured for the MVP. Production must set `DEBUG=false`
  and integrate an email provider.
- `ENVIRONMENT=test` switches SQLAlchemy to `NullPool` so ASGI test clients and synchronous
  TestClient WebSocket tests can share an engine safely.
- `SEED_DEMO_DATA` is read by the Docker entrypoint, not by application code.
- `STORAGE_BACKEND=local|s3|azure` selects the storage adapter at import time.

## 4. Backend conventions

- **Module shape:** `router.py` (HTTP only), `schemas.py` (Pydantic), `models.py`
  (SQLAlchemy), `service.py` (business logic).
- **Dependencies:** obtain the session with `Depends(get_db)` and the user with
  `Depends(get_current_user)` / `require_admin`. Never trust IDs or roles from a payload
  when they refer to the caller.
- **Transactions:** `get_db` commits after a successful request and rolls back on
  exceptions. Services call `flush()` and may rely on the request-level commit.
- **Errors:** raise `NotFoundError`, `ForbiddenError`, `ConflictError`,
  `BadRequestError`, `UnprocessableError` or `AppError`. Do not return ad-hoc error JSON.
- **Serialisation:** convert ORM objects with explicit helper functions in services
  (e.g. `product_brief`, `serialize_exchange`) to avoid relationship surprises.
- **Types:** annotate function signatures and use `Mapped[...]` in models.
- **New models:** add the module import to `backend/app/models.py`, then generate a
  migration.

### Adding an endpoint

1. Add/extend Pydantic schemas.
2. Implement business logic in the module service.
3. Add a thin router function with dependencies and response model.
4. Include the router in `app/main.py` if it is a new module.
5. Add tests (service-level + API-level) and update `docs/API.md`.

## 5. Database and migrations

```bash
cd backend
alembic revision --autogenerate -m "short description"
# review the generated file, especially partial indexes and constraints
alembic upgrade head
alembic downgrade -1
alembic current
```

Guidelines:

- Use UUID primary keys and timezone-aware timestamps.
- Prefer `native_enum=False` enums with CHECK constraints for easy evolution.
- Add indexes for new filter/sort paths.
- Preserve completed exchange/message history; soft-delete instead of hard-deleting.
- Partial unique indexes enforce “one pending request per pair”.
- Exchange acceptance must acquire product locks in ascending ID order, then the request
  row — see `accept_request` and the concurrency test.

## 6. Tests

```bash
cd backend && pytest -q
cd backend && pytest tests/test_exchanges.py::test_double_reservation_is_prevented -q
cd backend && pytest tests/test_ws_chat.py -q
```

The backend suite starts a **real PostgreSQL** instance via `pgserver` in
`tests/conftest.py` (data directory `/tmp/opencode/openbarter_pg_tests`), creates the schema
from SQLAlchemy metadata, and truncates between tests. This exercises row locks, partial
indexes and check constraints rather than SQLite approximations. No Docker is required.

Test coverage highlights:

- registration/login/refresh rotation/reuse detection/logout/reset,
- expired JWTs, unauthorized access, duplicate emails,
- product CRUD, image validation and limits, filtering, ownership,
- full exchange journey, double reservation under concurrency, rejection/withdrawal,
  cancellation, expiry, reviews,
- chat REST, membership, pagination, rate limits,
- WebSocket authentication, membership, delivery, typing, receipts, persistence,
  reconnect, invalid frames,
- moderation actions, suspension, audit logs, admin categories/stats.

Frontend:

```bash
cd frontend
npm test          # Vitest + Testing Library
npm run build     # tsc + production build
```

## 7. Seed and reset

```bash
cd backend
python -m scripts.seed
```

Idempotent: creates categories if missing, the admin if missing, demo users if missing,
and listings only when no products exist. Generated placeholder JPEGs are written to
`MEDIA_ROOT/products/<product-id>/`.

Reset a dev database:

```bash
docker compose down -v && docker compose up --build
# native: dropdb openbarter && createdb openbarter && alembic upgrade head
```

## 8. Frontend conventions

- Use the existing UI primitives (`Button`, `Form`, `Card`, `Modal`, `Badge`, `Tabs`,
  `Pagination`, `EmptyState`, `Alert`, `Avatar`, `Spinner`) for consistency.
- Server state belongs in TanStack Query; use stable query keys (`['products', params]`,
  `['requests', mode, status, page]`, `['conversation', id]`). Invalidate related keys
  after mutations.
- Forms use React Hook Form + Zod. Show field errors and a top-level server error.
- Route pages are lazy-loaded through `App.tsx`; new heavy screens should be lazy too.
- WebSocket hooks own reconnection; components should react to `status` and offer a REST
  fallback where meaningful.
- Respect the responsive layout: test at 360 px, 768 px and 1440 px widths.
- Icons come from `lucide-react`; brand colours are in `tailwind.config.js` (`brand`,
  `cream`, `parchment`, `ink`, `muted`, `sand`).

## 9. Debugging

- OpenAPI: <http://localhost:8000/docs>.
- Readiness: `curl http://localhost:8000/health/ready`.
- 401 loops: access tokens last 15 minutes; the SPA refreshes once. Replaying an old
  refresh token intentionally revokes the session family, so do not manually reuse cookies.
- WebSocket issues: check the browser network panel for `/ws/chat/{id}` upgrade, then the
  close code (`4401` auth, `4403` membership). Server logs show chat exceptions.
- Upload issues: confirm MIME type is one of JPEG/PNG/WebP/GIF and size ≤ 8 MB; the server
  decodes with Pillow before storing.
- Email flows: with `DEBUG=true`, the forgot-password response includes `reset_token` and
  registration includes `verification_token`.
- Test database stuck: stop stray pytest processes, then update `tests/conftest.py` to use
  a different `TEST_PG_DIR`, or terminate idle sessions in `openbarter_test`.

## 10. Code quality

- No hardcoded user IDs, secrets or frontend-only authorisation.
- No placeholder APIs or dead buttons; every visible action calls a working endpoint.
- Keep loading, empty, error and success states.
- Do not log passwords, tokens or message content.
- Update docs and `DEVELOPMENT_PROGRESS.md` when behaviour changes.
- Run backend tests, frontend tests and `npm run build` before finishing.

## 11. Known development limitations

- No SMTP provider: tokens are surfaced only in debug responses.
- WebSocket fan-out is single-process; see the Redis-ready interface in
  `core/websocket_manager.py`.
- Image moderation is manual.
- Search uses `ILIKE`, appropriate for one-city MVP scale.
- The expiry sweep runs every 15 minutes in the API process and also on request-list reads.
- Automated tests use `pgserver` binaries; on unusual platforms install a local PostgreSQL
  and point `tests/conftest.py` at it instead.
