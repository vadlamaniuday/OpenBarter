# OpenBarter — Deployment Guide

The application runs with Docker Compose locally and is ready for Azure App Service or
Azure Container Apps with managed PostgreSQL, Blob Storage and Key Vault.

## 1. Local Docker deployment

```bash
cp .env.example .env
# set SECRET_KEY (32+ random characters)
docker compose up --build
```

Services:

| Service | Port | Notes |
| --- | --- | --- |
| `frontend` | 5173 → 80 | nginx serves the SPA and proxies `/api`, `/media`, `/ws`, `/health` |
| `backend` | 8000 | Runs migrations, optional seed, then uvicorn |
| `postgres` | 5432 | Persistent `postgres_data` volume |
| media | – | Persistent `media_data` volume mounted at `/data/media` |

Verify:

```bash
curl http://localhost:8000/health
curl http://localhost:8000/health/ready
```

The backend entrypoint retries `alembic upgrade head` up to 30 times while PostgreSQL
starts, then optionally seeds demo data (`SEED_DEMO_DATA=true`), then starts uvicorn with
proxy headers.

## 2. Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `production` disables debug tokens/seed and should be used in Azure |
| `DEBUG` | `true` | Must be `false` in production |
| `SECRET_KEY` | placeholder | **Required** random secret; rotate with care (invalidates JWTs) |
| `DATABASE_URL` | local asyncpg URL | `postgresql+asyncpg://user:pass@host:5432/db` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `15` | Keep short |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `30` | |
| `COOKIE_SECURE` | `false` | **true** with HTTPS in production |
| `COOKIE_DOMAIN` | unset | Set when frontend/API share a parent domain |
| `FRONTEND_URL` | `http://localhost:5173` | Used for links/emails |
| `CORS_ORIGINS` | localhost origins | Comma-separated exact HTTPS origins |
| `DEFAULT_CITY` | `Bengaluru` | Initial market |
| `STORAGE_BACKEND` | `local` | `local`, `s3` or `azure` |
| `MEDIA_ROOT` | `media` | Local/Docker filesystem path |
| `MAX_UPLOAD_SIZE_MB` | `8` | Validated server-side |
| `S3_*` | – | Endpoint, region, bucket, keys, optional public base URL |
| `AZURE_STORAGE_CONNECTION_STRING` | – | Required when `STORAGE_BACKEND=azure` |
| `AZURE_STORAGE_CONTAINER` | `openbarter` | Blob container |
| `AZURE_STORAGE_PUBLIC_BASE_URL` | – | CDN/Front Door URL, optional |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | demo values | Used by the seed only |
| `EXCHANGE_REQUEST_EXPIRY_DAYS` | `7` | Pending request lifetime |
| `CHAT_RATE_LIMIT_PER_MINUTE` | `60` | Per-user message limit |
| `WEB_CONCURRENCY` | `1` | Uvicorn worker count; see WebSocket scaling |

Do not commit a real `.env`. In Azure, inject secrets from Key Vault.

## 3. Azure Container Apps (recommended)

```mermaid
flowchart TD
    User[Users] -->|HTTPS| FD[Azure Front Door / App Gateway<br/>TLS + WAF]
    FD --> FE[Container App: frontend<br/>nginx SPA + proxy]
    FE -->|/api /ws /media| BE[Container App: backend<br/>FastAPI]
    BE --> PG[(Azure Database for PostgreSQL<br/>Flexible Server)]
    BE --> Blob[(Azure Blob Storage<br/>product/avatar images)]
    BE --> KV[Azure Key Vault]
    BE --> AI[Application Insights / Log Analytics]
    ACR[Azure Container Registry] --> FE
    ACR --> BE
    GH[GitHub Actions] --> ACR
```

### Build and push images

```bash
az acr login --name <registry>
docker build -t <registry>.azurecr.io/openbarter-backend:<tag> ./backend
docker build -t <registry>.azurecr.io/openbarter-frontend:<tag> ./frontend
docker push <registry>.azurecr.io/openbarter-backend:<tag>
docker push <registry>.azurecr.io/openbarter-frontend:<tag>
```

The optional workflow `.github/workflows/publish-images.yml` publishes to GitHub Container
Registry; adapt it for ACR.

### Backend Container App

- Ingress: internal (frontend proxies) or external with CORS configured; port `8000`.
- Environment: `ENVIRONMENT=production`, `DEBUG=false`, `COOKIE_SECURE=true`,
  `CORS_ORIGINS=https://your-frontend-host`, `DATABASE_URL` from Key Vault,
  `STORAGE_BACKEND=azure`, `AZURE_STORAGE_CONNECTION_STRING` from Key Vault.
- Managed identity: grant `Key Vault Secrets User` and `Storage Blob Data Contributor`.
- Probes: liveness `/health`, readiness `/health/ready`.
- Min replicas 1 while WebSockets use the in-process manager; scale to 1 instance or add
  Redis Pub/Sub before scaling out.
- Run migrations in a release job/container command (`alembic upgrade head`) before the new
  revision receives traffic.

### Frontend Container App

- Ingress: external, port `80`.
- `nginx.conf` proxies `/api`, `/media`, `/ws`, `/health` to the backend hostname. In
  Container Apps, replace `backend:8000` with the backend app’s internal FQDN, or place
  Front Door in front and configure the proxy target accordingly.
- Health probe: `/`.

### Alternative: Azure App Service

- Deploy the backend container as a Linux Web App (custom container), set
  `WEBSITES_PORT=8000` and add the same app settings.
- Deploy the frontend container or a static build to Azure Static Web Apps; configure the
  `/api` and `/ws` paths to the backend, or call the API cross-origin with exact
  `CORS_ORIGINS`.
- Enable “Always On”, health check path `/health/ready`, and deployment slots for zero
  downtime.

## 4. Azure Database for PostgreSQL

- Use Flexible Server, PostgreSQL 16.
- Require SSL. The asyncpg URL may need `?ssl=require` (or use the server CA) depending on
  your networking configuration:
  `postgresql+asyncpg://user:pass@host:5432/openbarter?ssl=require`
- Restrict networking to the Container Apps environment / private endpoint.
- Enable automated backups (point-in-time restore) and geo-redundant backup for
  production.
- Create a least-privilege application user; do not use the server admin.
- Run `alembic upgrade head` as a release step; never rely on startup `create_all`
  (the application does not create tables at runtime).

## 5. Azure Blob Storage

1. Create a storage account and a private container, e.g. `openbarter`.
2. Set:
   ```
   STORAGE_BACKEND=azure
   AZURE_STORAGE_CONNECTION_STRING=...   # from Key Vault
   AZURE_STORAGE_CONTAINER=openbarter
   AZURE_STORAGE_PUBLIC_BASE_URL=https://cdn.example.com/openbarter   # optional
   ```
3. The adapter uploads the processed image and its thumbnail and stores URLs/keys in
   PostgreSQL. It deletes both blobs when a listing image or avatar is replaced/removed.
4. For private containers, front Blob Storage with Azure Front Door / CDN and a signed URL
   or public-read policy, or extend the adapter with SAS URL generation. Never store
   binaries in PostgreSQL.

## 6. Secrets and Key Vault

- Create a Key Vault and store `SECRET_KEY`, the database URL/password, the storage
  connection string and any S3/Azure credentials.
- Use Container Apps secret references or App Service Key Vault references; do not bake
  secrets into images or source.
- Rotate `SECRET_KEY` deliberately: all access and refresh tokens become invalid.
- Rotate database/storage credentials and redeploy.
- Keep `ADMIN_PASSWORD` out of production; create the admin through a controlled bootstrap
  and change the password.

## 7. HTTPS, cookies and CORS

- Terminate TLS at Front Door/App Gateway or the platform ingress.
- Set `COOKIE_SECURE=true`; refresh cookies are HttpOnly, SameSite=Lax and scoped to
  `/api/v1/auth`.
- Set `CORS_ORIGINS` to exact production frontend origins, never `*`, when cookies are used.
- Ensure the SPA reaches the API same-origin through nginx/Front Door where possible; this
  removes CORS entirely and keeps WebSocket URLs simple.
- Add HSTS at the edge (the API already sets `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`).

## 8. Observability

- Container/App Service stdout logs are structured by uvicorn/FastAPI; ship to Log
  Analytics or Application Insights.
- Health probes: `/health` (liveness), `/health/ready` (DB).
- Audit log table records admin report/user/listing actions.
- Add metrics/alerts for 5xx rate, p95 latency, DB connections, readiness failures,
  WebSocket connection counts, and report queue depth.
- Never log request bodies for auth endpoints, passwords, tokens or cookies.

## 9. Backups, retention and recovery

- PostgreSQL automated backups with point-in-time restore; test restores periodically.
- Blob Storage soft delete + versioning, lifecycle rules for orphan cleanup.
- Completed exchanges, messages, reviews and audit logs are preserved. Accounts are
  deactivated, not deleted.
- Keep refresh sessions ephemeral; they can be revoked at any time.

## 10. Scaling and WebSockets

The MVP uses an in-process `ConnectionManager`. On Azure:

| Replicas | Approach |
| --- | --- |
| 1 | Current in-process manager; enable session affinity if the platform requires it |
| 2+ | Implement `ConnectionManager` with Redis Pub/Sub and shared presence keys; scale horizontally |

Also consider a managed Redis (Azure Cache for Redis) and rate limiting backed by Redis if
you need consistent limits across instances. The HTTP API, chat persistence and
authorization are stateless.

## 11. Production checklist

- [ ] `ENVIRONMENT=production`, `DEBUG=false`, strong `SECRET_KEY`
- [ ] HTTPS everywhere, `COOKIE_SECURE=true`, exact CORS origins
- [ ] Managed PostgreSQL with SSL, backups and least-privilege user
- [ ] `alembic upgrade head` run as a release step
- [ ] Blob Storage + CDN configured; upload limits verified
- [ ] Email provider wired for verification/password reset; debug tokens off
- [ ] Demo users removed; admin credentials rotated
- [ ] Health probes and alerts configured
- [ ] Log aggregation and audit log retention configured
- [ ] Rate limits appropriate for expected traffic
- [ ] WebSocket scaling decision documented (single instance or Redis)
- [ ] Legal pages reviewed for the operating jurisdiction
- [ ] Backups and restore procedure tested
