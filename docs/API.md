# OpenBarter — API Reference

Base URL: `http://localhost:8000/api/v1` · Interactive docs: `http://localhost:8000/docs`
· OpenAPI JSON: `/openapi.json`.

Every endpoint is documented in FastAPI Swagger. This page is a human-readable map and
conventions reference.

## 1. Conventions

### Authentication

- `POST /auth/login` returns `access_token` (JWT, 15 minutes) in JSON and sets the
  `openbarter_refresh` HttpOnly cookie (path `/api/v1/auth`).
- Send `Authorization: Bearer <access_token>` on private requests.
- `POST /auth/refresh` uses the cookie, rotates it and returns a new access token.
- The SPA keeps only the access token in memory and bootstraps with `/auth/refresh`.

### Response envelopes

Single resources are returned directly. Lists use:

```json
{
  "items": [],
  "total": 42,
  "page": 1,
  "page_size": 12,
  "pages": 4
}
```

### Errors

```json
{
  "error": {
    "code": "conflict",
    "message": "One of the listings is no longer available.",
    "details": []
  }
}
```

| Status | Meaning |
| --- | --- |
| 400 | Business rule violation |
| 401 | Missing/invalid/expired access token |
| 403 | Authenticated but not allowed (or suspended account) |
| 404 | Not found or not visible to this user |
| 409 | State conflict (duplicate request, already reserved, already reviewed) |
| 422 | Request validation error; `details` lists field errors |
| 429 | Rate limited |

### Pagination and sorting

`?page=1&page_size=12` (`page_size` max 100). Product sorting:
`newest` (default), `oldest`, `value_asc`, `value_desc`.

---

## 2. Authentication

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | – | Create account, auto-login. Returns user + access token. In `DEBUG`, also `verification_token`. |
| POST | `/auth/login` | – | Returns `access_token`, `expires_in`, `user`; sets refresh cookie. |
| POST | `/auth/refresh` | cookie | Rotates refresh token; returns new access token + user. |
| POST | `/auth/logout` | cookie | Revokes refresh session and clears cookie. |
| POST | `/auth/verify-email` | – | Body `{ "token": "..." }`. |
| POST | `/auth/forgot-password` | – | Body `{ "email": "..." }`. Always generic; in `DEBUG` returns `reset_token`. |
| POST | `/auth/reset-password` | – | Body `{ "token": "...", "password": "..." }`; revokes all sessions. |

```bash
curl -i -X POST http://localhost:8000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"aarav@demo.openbarter.dev","password":"Demo@12345"}'
```

Returned user shape:

```json
{
  "id": "uuid", "email": "…", "full_name": "Aarav Sharma", "phone": null,
  "avatar_url": null, "city": "Bengaluru", "locality": "Indiranagar",
  "bio": null, "role": "user", "is_email_verified": true,
  "created_at": "…", "completed_exchanges": 0, "average_rating": null,
  "review_count": 0
}
```

---

## 3. Users and profiles

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/users/me` | user | Current private profile. |
| PATCH | `/users/me` | user | Update `full_name`, `phone`, `city`, `locality`, `bio`, `avatar_url`. |
| POST | `/users/me/avatar` | user | `multipart/form-data` field `file`; returns `{ avatar_url }`. |
| GET | `/users/{user_id}` | – | Public profile with completed swaps, rating, review count. |
| GET | `/users/{user_id}/products` | optional | Paginated listings; available only for others, all non-removed for self. |
| GET | `/users/{user_id}/reviews` | – | Paginated reviews received. |
| GET | `/users/{user_id}/reviews/summary` | – | Average, count and 1–5 distribution. |

Public profiles never expose email, phone or exact address.

---

## 4. Categories

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/categories` | – | Active categories with available product counts. |
| GET | `/admin/categories` | admin | All categories, including inactive. |
| POST | `/admin/categories` | admin | Create category. |
| PATCH | `/admin/categories/{category_id}` | admin | Update name/description/icon/active/order. |
| DELETE | `/admin/categories/{category_id}` | admin | Delete only if it has no listings. |

```json
{ "name": "Vintage Items", "description": "Collectables", "icon": "watch", "sort_order": 2 }
```

---

## 5. Products

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/products` | user | Create listing. |
| GET | `/products` | optional | Discover listings. |
| GET | `/products/{product_id}` | optional | Detail + related listings. |
| PATCH | `/products/{product_id}` | owner/admin | Edit fields or owner status (`draft/available/archived`). |
| DELETE | `/products/{product_id}` | owner/admin | Soft archive. |
| POST | `/products/{product_id}/images` | owner | Upload one image (`file`), max 5. |
| DELETE | `/products/{product_id}/images/{image_id}` | owner | Remove image + storage object. |

Create body:

```json
{
  "title": "AAA batteries (pack of 10)",
  "description": "Unopened AAA batteries. Ordered the wrong size.",
  "category_id": "uuid",
  "condition": "new",
  "reference_value": 80,
  "city": "Bengaluru",
  "locality": "Indiranagar",
  "looking_for": "AA batteries",
  "status": "available"
}
```

Discovery query parameters: `q`, `category_id`, `condition`, `city`, `locality`,
`min_value`, `max_value`, `status`, `sort`, `page`, `page_size`, `mine=true`,
`owner_id`. Public results are always `available`; owners can request `mine=true` and an
optional `status`.

Detail response:

```json
{
  "product": {
    "id": "uuid", "title": "…", "description": "…", "condition": "good",
    "reference_value": "80.00", "city": "Bengaluru", "locality": "Indiranagar",
    "looking_for": "AA batteries", "status": "available", "views_count": 12,
    "owner": { "id": "uuid", "full_name": "…", "city": "…", "locality": "…", "avatar_url": null },
    "category": { "id": "uuid", "name": "Electronics", "slug": "electronics", "product_count": 3 },
    "images": [{ "id": "uuid", "url": "/media/…", "thumbnail_url": "/media/…", "position": 0 }],
    "created_at": "…", "updated_at": "…"
  },
  "related": []
}
```

Image constraints: JPEG/PNG/WebP/GIF, 8 MB, decoded and resized with Pillow, thumbnails
generated, URLs only persisted in PostgreSQL.

---

## 6. Exchange requests

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/exchange-requests` | user | Offer one of your available listings for another. Creates conversation + notification. |
| GET | `/exchange-requests/incoming` | user | Requests for your listings. Optional `status`. |
| GET | `/exchange-requests/outgoing` | user | Requests you sent. Optional `status`. |
| GET | `/exchange-requests/{request_id}` | participant/admin | Request detail. |
| POST | `/exchange-requests/{request_id}/accept` | owner | Transactional reservation; returns the exchange. |
| POST | `/exchange-requests/{request_id}/reject` | owner | Decline pending request. |
| POST | `/exchange-requests/{request_id}/withdraw` | requester | Withdraw pending request. |

Create body:

```json
{
  "requested_product_id": "uuid",
  "offered_product_id": "uuid",
  "message": "Would you swap this week?"
}
```

Business rules: cannot request your own listing; offered/requested must be `available`;
must own the offered listing; one pending request per offer/target pair; no active exchange
on either product. Acceptance expires competing pending requests involving the products.

---

## 7. Exchanges

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/exchanges` | user | `status=all|active|completed|cancelled|disputed` (default all). |
| GET | `/exchanges/{exchange_id}` | participant/admin | Detail incl. `my_review_submitted`. |
| POST | `/exchanges/{exchange_id}/confirm` | participant | Record own handover confirmation. Second confirmation completes. |
| POST | `/exchanges/{exchange_id}/cancel` | participant | Cancel in-progress exchange; releases products. |
| POST | `/exchanges/{exchange_id}/dispute` | participant | Body `{ "reason": "..." }`; keeps reservation and flags issue. |
| GET | `/dashboard/summary` | user | Counts: active listings, incoming/outgoing pending, active/completed exchanges, unread messages. |

Exchange shape:

```json
{
  "id": "uuid", "exchange_request_id": "uuid", "status": "in_progress",
  "owner": { }, "requester": { }, "product_a": { }, "product_b": { },
  "conversation_id": "uuid", "owner_confirmed_at": null,
  "requester_confirmed_at": null, "completed_at": null, "cancelled_at": null,
  "dispute_reason": null, "created_at": "…", "my_review_submitted": false
}
```

---

## 8. Chat

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/conversations` | user | Paginated inbox with other participant, products, last message, unread count, presence. |
| GET | `/conversations/unread-count` | user | Total unread messages. |
| GET | `/conversations/{conversation_id}` | participant | Detail incl. participants and `other_last_read_at`. |
| GET | `/conversations/{conversation_id}/messages` | participant | Paginated history (page 1 = newest 50, returned ascending). |
| POST | `/conversations/{conversation_id}/messages` | participant | REST fallback: `{ "content": "..." }` (1–2000 chars). Persists + broadcasts. |
| POST | `/conversations/{conversation_id}/read` | participant | Update `last_read_at`; broadcasts read receipt. |

WebSocket endpoints:

- `GET /ws/chat/{conversation_id}?token=<access_token>`
- `GET /ws/notifications?token=<access_token>`

See [CHAT_SYSTEM.md](CHAT_SYSTEM.md) for the event protocol. Conversation membership is
always validated server-side.

---

## 9. Notifications

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/notifications` | user | Paginated; `unread_only=true` optional. |
| GET | `/notifications/unread-count` | user | Bell count. |
| PATCH | `/notifications/{notification_id}/read` | user | Mark one read. |
| POST | `/notifications/read-all` | user | Mark all read; returns `marked` and new count. |

Real-time notifications arrive on `/ws/notifications` as:

```json
{ "type": "notification", "notification": { "id": "…", "type": "new_chat_message", "title": "New message from Diya", "link": "/chat/…", "is_read": false, "created_at": "…" } }
```

---

## 10. Reviews

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/exchanges/{exchange_id}/reviews` | participant | Body `{ "rating": 1-5, "comment": "optional" }`. Exchange must be completed; one per reviewer. |
| GET | `/users/{user_id}/reviews` | – | Paginated reviews received. |
| GET | `/users/{user_id}/reviews/summary` | – | Average, count, distribution. |

---

## 11. Reports and moderation

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/reports` | user | Report a target. |
| GET | `/admin/reports` | admin | `status=open|under_review|resolved|dismissed`. |
| PATCH | `/admin/reports/{report_id}` | admin | Change status, add notes, remove listing, suspend reported member. |
| GET | `/admin/stats` | admin | Platform counters. |
| GET | `/admin/users` | admin | Search/paginate members with counts. |
| PATCH | `/admin/users/{user_id}` | admin | Change `is_active` / `role`. |
| GET | `/admin/products` | admin | Search/filter listings incl. report counts. |
| PATCH | `/admin/products/{product_id}` | admin | `status=removed|available|archived` + reason. |
| GET | `/admin/exchanges` | admin | Monitor exchanges by status. |
| PATCH | `/admin/exchanges/{exchange_id}` | admin | Resolve a stuck/disputed exchange: `{"action":"complete"\|"cancel"\|"reopen","notes":"…"}`. |

Report body:

```json
{
  "target_type": "product",
  "target_id": "uuid",
  "reason": "misleading_description",
  "description": "The photos do not match the item."
}
```

Reasons: `spam`, `misleading_description`, `prohibited_item`, `fraud`, `harassment`,
`other`. Target types: `product`, `user`, `message`, `exchange`. Duplicate open reports by
the same reporter are rejected.

Report resolution body:

```json
{
  "status": "resolved",
  "admin_notes": "Confirmed. Listing removed.",
  "remove_listing": true,
  "suspend_reported_user": false
}
```

---

## 12. Health (outside `/api/v1`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Liveness: `{ "status": "ok", "service": "OpenBarter" }`. |
| GET | `/health/ready` | Reads from PostgreSQL; 200 ready / 503 unavailable. |
