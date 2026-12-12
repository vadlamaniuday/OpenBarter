# OpenBarter — Database Design

PostgreSQL 16, SQLAlchemy 2.x (async, asyncpg) and Alembic. Every primary key is a UUID.
Timestamps are timezone-aware (`timestamptz`) in UTC. Enum-like columns are stored as
`VARCHAR` with named `CHECK` constraints (`native_enum=False`) to keep migrations simple.

## 1. ER diagram

```mermaid
erDiagram
    USERS ||--o{ REFRESH_SESSIONS : owns
    USERS ||--o{ PRODUCTS : lists
    CATEGORIES ||--o{ PRODUCTS : classifies
    PRODUCTS ||--o{ PRODUCT_IMAGES : has
    USERS ||--o{ EXCHANGE_REQUESTS : requests
    USERS ||--o{ EXCHANGE_REQUESTS : owns
    PRODUCTS ||--o{ EXCHANGE_REQUESTS : offered
    PRODUCTS ||--o{ EXCHANGE_REQUESTS : requested
    EXCHANGE_REQUESTS ||--o| CONVERSATIONS : creates
    EXCHANGE_REQUESTS ||--o| EXCHANGES : becomes
    PRODUCTS ||--o{ EXCHANGES : product_a
    PRODUCTS ||--o{ EXCHANGES : product_b
    CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : includes
    USERS ||--o{ CONVERSATION_PARTICIPANTS : joins
    CONVERSATIONS ||--o{ MESSAGES : contains
    USERS ||--o{ MESSAGES : sends
    USERS ||--o{ NOTIFICATIONS : receives
    EXCHANGES ||--o{ REVIEWS : allows
    USERS ||--o{ REVIEWS : writes
    USERS ||--o{ REVIEWS : receives
    USERS ||--o{ REPORTS : files
    USERS ||--o{ REPORTS : reported
    PRODUCTS ||--o{ REPORTS : target
    EXCHANGES ||--o{ REPORTS : target
    MESSAGES ||--o{ REPORTS : target
    USERS ||--o{ AUDIT_LOGS : performs
```

## 2. Tables

### `users`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `email` | varchar(320) | unique, lowercase-normalised |
| `hashed_password` | varchar(255) | Argon2id |
| `full_name` | varchar(120) | |
| `phone` | varchar(30) | optional, private |
| `avatar_url` | text | optional |
| `city`, `locality` | varchar | public |
| `bio` | text | optional |
| `role` | varchar(5) | `user` / `admin`, CHECK |
| `is_active` | boolean | suspension flag |
| `is_email_verified` | boolean | |
| `email_verification_token_hash`, `email_verification_expires_at` | | hashed token |
| `password_reset_token_hash`, `password_reset_expires_at` | | hashed token |
| `last_login_at`, `created_at`, `updated_at` | timestamptz | |

Indexes: unique `email`, `role`, `created_at` via ordering queries.

### `refresh_sessions`

Opaque refresh-token records. `token_hash` is unique (SHA-256). `expires_at`, `revoked_at`,
`replaced_by_session_id` (self-FK) support rotation and reuse detection. Cascades with the
user.

### `categories`

`name` and `slug` unique. `icon` stores a Lucide icon name. `is_active` controls public
visibility; `sort_order` controls catalogue ordering.

### `products`

| Column | Notes |
| --- | --- |
| `owner_id` FK users RESTRICT | |
| `category_id` FK categories RESTRICT | |
| `title` varchar(140) | indexed |
| `description` text | |
| `condition` | `new`, `like_new`, `good`, `fair`, `worn` |
| `reference_value` numeric(12,2) | optional, CHECK ≥ 0, informational only |
| `city`, `locality` | indexed/filterable |
| `looking_for` text | what the owner wants |
| `status` | `draft`, `available`, `reserved`, `exchanged`, `archived`, `removed` |
| `views_count` integer | atomic increment on public detail view |
| `archived_at`, `created_at`, `updated_at` | |

Indexes: `owner_id`, `category_id`, `condition`, `status`, `(city,status)`,
`(status,created_at)`, `title`.

### `product_images`

`product_id` FK CASCADE, `url`, `thumbnail_url`, `storage_key`, `position`. Index on
`(product_id, position)`. Binaries are never stored in PostgreSQL.

### `exchange_requests`

| Column | Notes |
| --- | --- |
| `requester_id`, `owner_id` | FKs users RESTRICT, CHECK distinct |
| `offered_product_id`, `requested_product_id` | FKs products RESTRICT, CHECK distinct |
| `status` | pending/accepted/rejected/withdrawn/cancelled/expired |
| `message` text | optional note |
| `responded_at`, `expires_at` | |
| `created_at`, `updated_at` | |

Constraints:

- Partial unique index `(offered_product_id, requested_product_id) WHERE status='pending'`.
- Partial unique index `(requester_id, requested_product_id) WHERE status='pending'`.
- Indexes on each participant/product and `status`.

### `exchanges`

Unique `exchange_request_id` (one exchange per request), `product_a_id` (requested
product), `product_b_id` (offered product), owner/requester FKs, status
(`in_progress/completed/cancelled/disputed`), dual confirmation timestamps,
`completed_at`, `cancelled_at`, `cancelled_by_id`, `dispute_reason`.
CHECK products and participants are distinct. Indexes on both products and participants.

### `conversations`

`exchange_request_id` unique FK (CASCADE), `last_message_at` indexed for inbox ordering,
`created_at`, `updated_at`.

### `conversation_participants`

`conversation_id` FK CASCADE, `user_id` FK CASCADE, unique together, `joined_at`,
`last_read_at` (nullable). Indexes on conversation and user.

### `messages`

`conversation_id` FK CASCADE, `sender_id` FK RESTRICT, `content` text, `message_type`
(`text` for MVP, `image`/`system` reserved), `attachment_url` and `attachment_metadata`
(reserved for future image messages), `created_at`, `edited_at`, `deleted_at`.
Index `(conversation_id, created_at)` plus individual indexes.

### `notifications`

`user_id` FK CASCADE, `type` (13 event values), `title`, `body`, `link`, `data` JSON,
`is_read`, `read_at`, `created_at`. Index `(user_id, is_read)` and `created_at`.

### `reviews`

`exchange_id` FK CASCADE, `reviewer_id`, `reviewee_id` FKs CASCADE, `rating` smallint CHECK
1–5, `comment`, `created_at`. Unique `(exchange_id, reviewer_id)`, CHECK
`reviewer_id <> reviewee_id`. Indexes on all three references.

### `reports`

`reporter_id` FK RESTRICT, `target_type` (product/user/message/exchange), nullable target
references (`product_id`, `reported_user_id`, `conversation_id`, `message_id`,
`exchange_id`), `reason`, `description`, `status` (open/under_review/resolved/dismissed),
`admin_notes`, `resolved_by_id`, `resolved_at`. Index `(status, created_at)`.

### `audit_logs`

`admin_id` FK SET NULL, `action`, `entity_type`, `entity_id`, `details` JSON,
`created_at`. Written for report decisions, user changes and listing status changes.

## 3. Referential and deletion policy

| Relationship | Policy | Reason |
| --- | --- | --- |
| refresh_sessions → users | CASCADE | Session has no meaning without account |
| products → users/categories | RESTRICT | Prevent accidental loss of listing history |
| exchange_requests/exchanges → products/users | RESTRICT | Preserve completed exchange records |
| conversations → exchange_requests | CASCADE | Conversation is owned by its request |
| messages → conversations | CASCADE | Logical conversation deletion only |
| messages → users | RESTRICT | Preserve authorship |
| reviews → exchanges | CASCADE | Reviews follow their exchange record |
| notifications → users | CASCADE | Personal, ephemeral |
| reports → reporter | RESTRICT | Accountability |
| reports → reported user/product | CASCADE | Remove target-specific reports if hard-deleted |
| audit_logs → admin | SET NULL | Retain audit history after admin removal |

Accounts are **deactivated** (`is_active=false`), not hard-deleted. Products are
archived/removed (soft), not hard-deleted. This keeps exchange and message history intact
while removing public exposure.

## 4. Transactions and locking

- Session strategy: one `AsyncSession` per HTTP request. `get_db` commits on success and
  rolls back on any exception.
- Exchange acceptance locks product rows in ascending UUID order with `FOR UPDATE`, then
  re-reads and locks the request row. Competing pending requests are updated in the same
  transaction (verified deadlock-free by a concurrent test).
- Confirmation, cancellation and dispute lock the exchange row; cancellation additionally
  locks both products in deterministic order.
- View counters use an atomic SQL `UPDATE ... RETURNING`.
- Request expiry uses `FOR UPDATE SKIP LOCKED` so the background sweep never blocks
  interactive traffic.

## 5. Migrations

```bash
cd backend
alembic upgrade head          # apply
alembic revision --autogenerate -m "describe change"
alembic downgrade -1          # roll back one revision
alembic current               # show revision
alembic history               # list revisions
```

The application never calls `create_all` at startup. Docker starts with
`alembic upgrade head` in `docker-entrypoint.sh`; production must run migrations as a
separate release step where required.

## 6. Seeding and reset

```bash
cd backend
python -m scripts.seed        # idempotent categories/admin/demo users/products
```

The seed refuses to run when `ENVIRONMENT=production`. It creates 11 categories, an admin,
four demo members, twelve listings with generated JPEG + thumbnail files, and prints demo
credentials. To reset a development database: `docker compose down -v` (Docker) or drop
and recreate the database, then run `alembic upgrade head` and the seed again.
