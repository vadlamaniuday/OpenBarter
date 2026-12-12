# OpenBarter — Product Requirements Document

## 1. Overview

OpenBarter is a hyperlocal peer-to-peer barter marketplace where members exchange
products directly, without money. A member lists an unwanted product, describes what they
want in return, and discovers other members willing to swap. The platform coordinates the
request, the conversation, the handover and the post-exchange review.

**Tagline:** Exchange what you have for what you need.

**Initial market:** One city in India, configurable via `DEFAULT_CITY` (default
Bengaluru). Currency for indicative values: INR (₹). Language: English. Timezone:
Asia/Kolkata.

## 2. Problem and vision

Households accumulate usable products they no longer need — wrong-size batteries, an old
desk, duplicate gifts, books read once. At the same time, neighbours buy replacements.
OpenBarter reduces waste and spending by making unused products visible and swappable
within a short distance.

**Product principles**

1. No money, auctions, payments or cash adjustments.
2. Local first: city and locality are first-class filters.
3. Trust through transparency: honest listings, in-app chat, reviews after completed swaps.
4. Simple, safe lifecycle: request → accept → reserve → hand over → dual confirmation.
5. A modern marketplace feel, not a CRUD demo.

## 3. Roles

### Guest

- Browse, search and filter available listings.
- View public product details and public member profiles.
- Must authenticate before requesting, chatting, listing or reporting.

### Member (`user`)

- Manage profile, avatar, bio, city and locality.
- Create, edit, archive and remove their own listings (subject to lifecycle rules).
- Upload and delete listing images.
- Browse and search the marketplace.
- Send exchange requests by offering one of their available listings.
- Accept, reject (owner) or withdraw (requester) pending requests.
- Chat with the other participant while a request or exchange exists.
- Confirm the physical handover; review the other participant after completion.
- Cancel or report an exchange.
- Report listings, members, messages and exchange activity.
- Receive in-app and real-time notifications.

### Administrator (`admin`)

- View platform statistics and moderation queue.
- Review and resolve reports.
- Remove listings and suspend/restore members.
- Manage product categories.
- Monitor exchanges, resolve stuck/disputed exchanges, and audit sensitive actions.

## 4. Functional requirements

### 4.1 Authentication and accounts

| ID | Requirement |
| --- | --- |
| AUTH-01 | Register with full name, email, password, city and locality. Email must be unique (case-insensitive). |
| AUTH-02 | Passwords require at least 8 characters with a letter and a number, hashed with Argon2id. |
| AUTH-03 | Login issues a short-lived access token and a rotating HttpOnly refresh cookie. |
| AUTH-04 | Refresh rotation detects reuse of a revoked token and revokes the session family. |
| AUTH-05 | Logout revokes the refresh session. |
| AUTH-06 | Email verification and password reset token flows are available. |
| AUTH-07 | Suspended accounts are denied on HTTP and WebSocket access. |

### 4.2 Profiles

- Public: name, avatar, city, locality, bio, joined date, completed exchanges, average
  rating, review count, available listings, review history.
- Private: email, phone, verification state, role.
- Exact addresses and contact details are never shown publicly.

### 4.3 Listings

Required fields: title, description, category, condition, city, locality, what the owner
wants in exchange, and 1–5 images. Indicative reference value is optional.

Lifecycle: `draft → available → reserved → exchanged`, plus `archived` and `removed`.

Rules:

- Only the owner may edit or archive. Only administrators may remove.
- Reserved listings cannot be offered in new requests.
- Exchanged listings cannot be reused.
- Archived/removed/draft listings are not publicly discoverable.
- Reference value is never presented as a selling price.
- Basic prohibited-content keyword screening runs on create/update; admins moderate.

### 4.4 Discovery

Search title and description; filter category, condition, city, locality and reference
value range; sort newest/oldest/value; paginate. Only `available` listings appear by
default. Related listings share a category.

### 4.5 Exchange engine

Request statuses: `pending`, `accepted`, `rejected`, `withdrawn`, `cancelled`, `expired`.
Exchange statuses: `in_progress`, `completed`, `cancelled`, `disputed`.

Acceptance transaction (PostgreSQL):

1. Lock both product rows in a stable order.
2. Verify request is pending, actor is the requested product’s owner, both products are
   `available`, and ownership is unchanged.
3. Verify neither product participates in another active exchange.
4. Reserve both products, mark request `accepted`, create the exchange.
5. Expire other pending requests involving either product.
6. Commit; any failure rolls back.

Completion requires independent confirmations from both participants. Two confirmations
mark the exchange `completed` and both products `exchanged`. Cancellation releases both
products. Disputes preserve the reservation and alert the other party/admin queue.

### 4.6 Chat

- One conversation per exchange request, available from submission and retained after
  acceptance.
- Only the two participants can read or write; administrators cannot read chats.
- Text messages up to 2,000 characters, persisted in PostgreSQL.
- Real-time WebSocket delivery, typing indicators, read receipts, online presence,
  unread counts, message history and reconnection.
- REST fallback for sending messages.
- Rate-limited; sender IDs always come from the authenticated session.

### 4.7 Notifications

Events: new/accepted/rejected/withdrawn request, new chat message (deduplicated per
conversation), exchange cancelled/completed/disputed, new review, listing reported,
listing removed, account suspended. Bell with unread count, notifications page, mark one
or all as read, deep links.

### 4.8 Reviews

Only after a completed exchange, one per participant per exchange, 1–5 stars with optional
comment. Self-reviews are impossible. Profiles show average and distribution.

### 4.9 Reporting and moderation

Report products, users, messages or exchanges with a reason (spam, misleading,
prohibited, fraud, harassment, other). Admins see the queue, add notes, change status,
optionally remove the listing and/or suspend the reported member. Actions are audit-logged.

## 5. Non-functional requirements

- **Responsive** from mobile to desktop; accessible labels, focus states, keyboard send.
- **Security:** server-side authorisation, validated inputs, parameterised ORM queries,
  XSS-safe React rendering, CSRF-resistant cookie settings, rate limits, secure uploads.
- **Reliability:** database constraints, partial unique indexes, transactions and row locks.
- **Observability:** structured application logs, health/readiness endpoints, audit log.
- **Portability:** Docker Compose locally; Azure App Service/Container Apps-ready.
- **Testing:** Pytest for backend (including WebSocket and concurrency), Vitest/RTL for
  frontend.

## 6. Out of scope for the MVP

Payment gateways, cash adjustments, auctions, shipping/logistics, video calls, native
mobile apps, Elasticsearch, automated image moderation, multi-language UI, multi-instance
WebSocket fan-out (interface prepared), full email delivery provider.

## 7. Success measures

- A new member can list, request, chat, accept and complete an exchange without support.
- Zero double reservations under concurrent acceptance.
- Accepted/completed states are consistent across products, requests and exchanges.
- Chat messages persist across refresh and reconnect.
- Moderation can remove a prohibited listing and suspend an account in under a minute.
