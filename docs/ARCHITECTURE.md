# OpenBarter — Architecture

## 1. High-level design

OpenBarter is a **modular monolith**: one deployable FastAPI process with clearly separated
domain modules, one React SPA, one PostgreSQL database and an object-storage adapter. This
keeps transactions and authorisation simple while preserving boundaries that can be split
later if scale demands it.

```mermaid
flowchart LR
    subgraph Browser["Browser (React SPA)"]
        SPA["React 19 + TypeScript<br/>Vite, Router, TanStack Query"]
        WSClient["WebSocket clients<br/>chat + notifications"]
    end

    subgraph Edge["Edge"]
        Nginx["nginx<br/>static files + reverse proxy"]
    end

    subgraph API["FastAPI modular monolith"]
        Routers["Routers<br/>validation + HTTP"]
        Services["Services<br/>business logic"]
        Core["Core<br/>security, DB, storage,<br/>WS manager, rate limits"]
        WS["WebSocket endpoints<br/>/ws/chat, /ws/notifications"]
    end

    DB[("PostgreSQL 16")]
    Files["Local media volume<br/>or S3-compatible storage"]

    SPA --> Nginx
    WSClient --> Nginx
    Nginx --> Routers
    Nginx --> WS
    Routers --> Services
    Services --> Core
    WS --> Services
    Services --> DB
    Core --> DB
    Core --> Files
```

### Runtime paths

- **HTTP:** nginx → FastAPI → router (schema validation) → service (business rules,
  transactions) → SQLAlchemy async session → PostgreSQL.
- **WebSocket:** nginx (upgrade) → `/ws/chat/{conversation_id}` or
  `/ws/notifications` → token authentication → membership check → in-process
  `ConnectionManager` → persistence in PostgreSQL → broadcast.
- **Images:** multipart upload → Pillow validation/resize/thumbnail → storage adapter
  (local filesystem in development, S3 in production) → URL persisted in PostgreSQL.

## 2. Backend structure

```text
app/
├── main.py                     # FastAPI app, lifespan, CORS, middleware, routers
├── models.py                   # imports every model (mapper registry for Alembic/tests)
├── core/
│   ├── config.py               # pydantic-settings, env-driven configuration
│   ├── database.py             # async engine, session factory, Base, mixins
│   ├── security.py             # Argon2, JWT, opaque tokens, UTC helpers
│   ├── storage.py              # LocalStorage / S3Storage + image processing
│   ├── websocket_manager.py    # ConnectionManager interface + in-process implementation
│   └── rate_limit.py           # sliding-window limiter
├── common/
│   ├── dependencies.py         # DB, authenticated user, admin, WS authentication
│   ├── exceptions.py           # AppError hierarchy + consistent JSON handlers
│   └── pagination.py           # Page[T], pagination params, MessageResponse
└── modules/
    ├── auth/                   # refresh sessions, register/login/refresh/reset
    ├── users/                  # profiles, public stats, avatars
    ├── categories/             # public list + admin CRUD
    ├── products/               # lifecycle, images, discovery
    ├── exchanges/              # requests, locking, completion, disputes
    ├── chat/                   # conversations, messages, REST + WebSocket
    ├── notifications/          # persistence + real-time delivery
    ├── reviews/                # post-completion ratings
    └── moderation/             # reports, admin actions, audit log
```

Every module separates `router.py` (HTTP/validation), `schemas.py` (Pydantic v2),
`models.py` (SQLAlchemy) and `service.py` (business logic). Routers never contain core
business rules; services never fabricate HTTP responses.

## 3. Frontend architecture

- **React 19 + TypeScript + Vite**, route-level code splitting with `React.lazy`.
- **TanStack Query** owns server state, caching, invalidation and retries. No global store
  is needed for marketplace data.
- **React Hook Form + Zod** for typed forms and client-side validation.
- **Axios client** holds the access token in memory, attaches the bearer header, and
  transparently refreshes once on a 401. The refresh call is single-flight so React
  StrictMode double-effects (or simultaneous 401s) cannot rotate the same token twice.
- **AuthProvider** bootstraps the session by calling `/auth/refresh`; there is no access
  token in `localStorage`.
- **WebSocket hooks** reconnect with exponential backoff, refresh the access token on
  close code 4401, and expose status to the UI.
- **Design system:** brand forest-green palette, cream background, rounded cards, Lucide
  icons, reusable Button/Input/Field/Modal/Badge/Tabs/Pagination/EmptyState/Toast
  components. Layouts are responsive by default; the chat composer supports Enter to send
  and Shift+Enter for a new line.
- **Route protection:** `ProtectedRoute` and `AdminRoute` wrap nested routes; server-side
  authorisation remains authoritative.

## 4. Authentication and sessions

```mermaid
sequenceDiagram
    participant SPA
    participant API
    participant DB

    SPA->>API: POST /auth/login {email,password}
    API->>DB: fetch user, verify Argon2 hash
    API->>DB: insert refresh_session (sha256(token))
    API-->>SPA: access token (15 min) + user
    API-->>SPA: Set-Cookie refresh (HttpOnly, SameSite=Lax, path=/api/v1/auth)
    SPA->>API: GET /users/me (Bearer access)
    Note over SPA: access token expires or page reloads
    SPA->>API: POST /auth/refresh (cookie)
    API->>DB: validate hash, not revoked/expired
    API->>DB: revoke old session, insert new session
    API-->>SPA: new access token + rotated cookie
```

- Refresh tokens are opaque (48 random bytes), hashed with SHA-256 at rest.
- Replaying a revoked refresh token revokes every active session for that account.
- Access tokens are JWTs with `sub`, `role`, `type=access`, `iat`, `exp`.
- Roles are checked on the server; no endpoint trusts a role claim from the client.
- Password reset revokes all refresh sessions.

## 5. Exchange concurrency design

The central business invariant is **one active exchange per product**. The implementation
uses database row locks and a consistent lock order.

```mermaid
sequenceDiagram
    participant Owner
    participant API1 as API tx A
    participant API2 as API tx B
    participant DB

    Owner->>API1: accept request 1
    Owner->>API2: accept request 2 (competing)
    API1->>DB: SELECT products ... ORDER BY id FOR UPDATE
    API2->>DB: SELECT products ... ORDER BY id FOR UPDATE (waits)
    API1->>DB: verify available, no active exchange
    API1->>DB: reserve both products, accept, create exchange, expire competitors
    API1->>DB: COMMIT
    API2->>DB: acquires locks, re-reads request
    API2->>DB: request expired / product reserved -> ROLLBACK 409
```

Key decisions:

1. **Products are locked first in deterministic ID order**, then the request row. An earlier
   implementation locked request rows first and deadlocked when two acceptances tried to
   expire each other; the current order was verified with a concurrent Pytest test.
2. The request is re-read after product locks so a competing request cannot be accepted.
3. `exchanges` has a unique `exchange_request_id`; partial unique indexes prevent duplicate
   pending requests for the same offer/target pair and for the same requester/target.
4. Competing pending requests involving the reserved products are marked `expired` in the
   same transaction.
5. Any failure propagates through the request-scoped session and rolls back the whole
   transaction (`get_db` commits on success, rolls back on error).

## 6. Image storage

`core/storage.py` exposes one interface with two implementations:

| Backend | Use |
| --- | --- |
| `LocalStorage` | Development and Docker with a persistent `media_data` volume |
| `S3Storage` | AWS S3, MinIO, or an Azure Blob S3 gateway |

Validation: allowed MIME types (JPEG/PNG/WebP/GIF), 8 MB limit, Pillow decode +
`verify()`, resize to max 2400 px, generate a 600 px thumbnail, unique keys per product.
Only URLs/keys are stored in PostgreSQL. S3 URLs can be customised with
`S3_PUBLIC_BASE_URL`. For production, prefer private buckets plus presigned URLs or a CDN;
the adapter is intentionally small so this can be swapped.

## 7. Real-time architecture

- `ConnectionManager` is an abstract interface with an in-process implementation.
- Conversation sockets are tracked per `(conversation_id, user_id)` and notification
  sockets per `user_id`.
- Presence events are emitted when the first/last socket for a participant connects or
  disconnects.
- Messages are persisted and flushed **before** broadcast.
- A Redis Pub/Sub implementation can subclass/replace the manager for multi-instance
  deployments; the rest of the code depends only on the interface.
- See [CHAT_SYSTEM.md](CHAT_SYSTEM.md) for the complete protocol.

## 8. Error handling and API conventions

- `AppError` subclasses (`NotFoundError`, `ForbiddenError`, `ConflictError`, …) map to
  consistent JSON: `{"error": {"code", "message", "details?"}}`.
- Validation errors return field-level details for forms.
- All list endpoints return `Page[T]` with `items/total/page/page_size/pages`.
- Proper status codes: 201 for creation, 204 where no body, 400/403/404/409/422/429.
- OpenAPI is generated automatically at `/openapi.json` and rendered at `/docs`.

## 9. Configuration and deployment

- All secrets and environment-specific values come from environment variables
  (`pydantic-settings`); no credentials are hardcoded.
- `ENVIRONMENT=production` disables debug token exposure and seed refusal.
- Docker Compose runs postgres, backend (migrations + API) and nginx-served frontend.
- The same images can run on Azure App Service or Container Apps with:
  - managed PostgreSQL (`DATABASE_URL`),
  - Azure Blob Storage via an S3 gateway or the storage adapter,
  - Azure Key Vault for secrets,
  - HTTPS-terminated ingress and `COOKIE_SECURE=true`.
- Health endpoints: `/health` (liveness) and `/health/ready` (database check).
- Graceful shutdown cancels the expiry sweeper and disposes the SQLAlchemy engine.

## 10. Deliberate trade-offs

| Choice | Reason |
| --- | --- |
| Modular monolith, not microservices | One transaction boundary for exchanges, simpler ops for an MVP |
| In-process WS manager | Single instance MVP; interface prepared for Redis |
| ILIKE search, not Elasticsearch | Adequate for one city; no extra infrastructure |
| Local storage fallback | Keeps `docker compose up` self-contained; S3 for production |
| Debug tokens in dev | No SMTP configured; production should wire an email provider |
| Admin cannot read chats | Privacy by design; reports provide message context |
| No automated image moderation | Manual admin review for MVP |
