# OpenBarter — Chat and WebSocket System

Chat is a core MVP feature, not a placeholder. Every exchange request creates a
conversation; the same conversation carries through to the accepted exchange.

## 1. Data model

```mermaid
erDiagram
    EXCHANGE_REQUESTS ||--|| CONVERSATIONS : "1 request = 1 conversation"
    CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : "exactly 2"
    CONVERSATIONS ||--o{ MESSAGES : contains
    USERS ||--o{ CONVERSATION_PARTICIPANTS : joins
    USERS ||--o{ MESSAGES : sends
```

- `conversations(id, exchange_request_id UNIQUE, last_message_at, created_at, updated_at)`
- `conversation_participants(id, conversation_id, user_id, joined_at, last_read_at)`
  with unique `(conversation_id, user_id)`
- `messages(id, conversation_id, sender_id, content, message_type, attachment_url,
  attachment_metadata, created_at, edited_at, deleted_at)` with index
  `(conversation_id, created_at)`

The model keeps `message_type` extensible (`text`, reserved `image`, `system`) so image
attachments can be added without schema redesign. The MVP only accepts text.

## 2. Access rules

1. A conversation is created when an exchange request is submitted, with exactly the
   requester and the requested product’s owner as participants.
2. Only those two users can list, read, send or mark read. Administrators cannot read
   conversations.
3. Conversation IDs are never trusted blindly: every REST call and every WebSocket
   handshake performs a membership query.
4. Unauthorised WebSocket handshakes are closed with code `4401` (bad/expired token) or
   `4403` (not a participant).
5. Conversation access is not revoked when a request is rejected, so participants can
   finish the conversation; messages remain historically available.

## 3. REST API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/conversations` | Inbox, sorted by latest activity (`last_message_at`, then `updated_at`). |
| GET | `/api/v1/conversations/unread-count` | Total unread messages across conversations. |
| GET | `/api/v1/conversations/{id}` | Detail with participants, products, request/exchange status, `other_last_read_at`. |
| GET | `/api/v1/conversations/{id}/messages` | Paginated history. Page 1 is the newest page; items are returned in ascending time order. |
| POST | `/api/v1/conversations/{id}/messages` | Send fallback when a socket is unavailable. Persists and broadcasts. |
| POST | `/api/v1/conversations/{id}/read` | Set `last_read_at = now`, broadcast a receipt, return unread count. |

Unread count = messages in the conversation where `sender_id != me`, `deleted_at IS NULL`,
and `created_at > my last_read_at` (or all such messages when `last_read_at` is null).

## 4. WebSocket handshake

```
wss://host/ws/chat/{conversation_id}?token=<access_token>
```

1. Read `token` from the query string.
2. Decode and validate the JWT (`type=access`, signature, expiry).
3. Load the user; reject inactive accounts.
4. Query `conversation_participants` for `(conversation_id, user_id)`.
5. Register the socket in the `ConnectionManager`, accept, and emit presence.

```
wss://host/ws/notifications?token=<access_token>
```

The notification socket only receives server events and accepts `ping` text frames. It
does not expose conversation content.

## 5. Event protocol

### Client → server (chat)

```json
{ "type": "message", "content": "Would you be available to exchange tomorrow?" }
{ "type": "typing_start" }
{ "type": "typing_stop" }
{ "type": "message_read" }
{ "type": "ping" }
```

- `content` is required, stripped, limited to 2,000 characters, and must be non-empty.
- The server derives `sender_id` from the authenticated user; client-supplied sender IDs
  are ignored.
- `message_read` updates the participant’s `last_read_at`.

### Server → client

**Message**

```json
{
  "type": "message",
  "message": {
    "id": "uuid",
    "conversation_id": "uuid",
    "sender_id": "uuid",
    "content": "Would you be available to exchange tomorrow?",
    "message_type": "text",
    "created_at": "2026-12-10T15:20:00Z",
    "edited_at": null,
    "deleted_at": null
  }
}
```

The message is written and flushed to PostgreSQL **before** the broadcast. The sender also
receives the canonical message (so the UI can reconcile optimistic state).

**Typing**

```json
{ "type": "typing_start", "conversation_id": "uuid", "user_id": "uuid", "user_name": "Diya Nair" }
{ "type": "typing_stop", "conversation_id": "uuid", "user_id": "uuid", "user_name": "Diya Nair" }
```

Typing events are ephemeral and not persisted. They are broadcast only to the other
participant.

**Read receipt**

```json
{
  "type": "message_read",
  "conversation_id": "uuid",
  "user_id": "uuid",
  "last_read_at": "2026-12-10T15:21:00Z"
}
```

The client shows “Seen” under its latest message when `last_read_at >= created_at`.

**Presence**

```json
{ "type": "user_online", "user_id": "uuid" }
{ "type": "user_offline", "user_id": "uuid" }
```

Presence is per conversation socket (first connection = online, last disconnect =
offline). The notification socket also feeds global presence for the inbox.

**Errors**

```json
{ "type": "error", "code": "rate_limited", "message": "You are sending messages too quickly" }
```

Codes: `invalid_json`, `invalid_payload`, `invalid_message`, `rate_limited`,
`unknown_event`, `server_error`.

**Heartbeat**

`{"type":"ping"}` → `{"type":"pong"}`. The SPA sends a JSON ping every 25 seconds.

## 6. Delivery, persistence and reconnection

```mermaid
sequenceDiagram
    participant A as Alice
    participant API
    participant DB
    participant B as Bharat

    A->>API: WS {type:message, content}
    API->>API: authenticate + membership (at handshake)
    API->>DB: INSERT message; UPDATE conversation.last_message_at
    API->>DB: FLUSH (message is durable before broadcast)
    API->>A: message event (canonical echo)
    API->>B: message event
    API->>DB: notification upsert (deduplicated per conversation)
    B-->>API: WS {type:message_read}
    API->>DB: UPDATE participant.last_read_at
    API->>A: message_read event
```

- History comes from PostgreSQL on every page load, never from process memory.
- On refresh or reconnect the client re-fetches `/messages` and reconnects; messages are
  never lost.
- The client maintains a message map keyed by ID and merges history + live events.
- Reconnect uses exponential backoff (max 20 s). Close code `4401` triggers a token
  refresh before retry; `4403` stops retrying.
- If the socket is not open, the composer falls back to the REST POST endpoint. REST also
  broadcasts, so other connected participants receive the message.

## 7. Rate limiting and abuse protection

- Sliding-window limiter: `CHAT_RATE_LIMIT_PER_MINUTE` messages per user (default 60).
- Every WebSocket frame counts toward a broader 180 events/minute per user.
- Authentication endpoints have separate per-IP limits (login/register/forgot/reset).
- Content: null bytes removed, whitespace-trimmed, max 2,000 characters.
- XSS: content is stored as plain text and rendered by React as text; no `dangerouslySetInnerHTML`.
- Users can report an individual message; the report carries the message, conversation and
  sender IDs to the moderation queue.
- No private contact information is shared automatically; safety copy tells users not to
  share OTPs, bank details or payment information.

## 8. Scaling

`ConnectionManager` is an abstract interface:

```python
async def connect_conversation(conversation_id, user_id, websocket) -> None
async def disconnect_conversation(conversation_id, user_id, websocket) -> None
async def connect_user(user_id, websocket) -> None
async def disconnect_user(user_id, websocket) -> None
async def broadcast_conversation(conversation_id, payload, exclude_user_id=None) -> None
async def send_to_user(user_id, payload) -> None
def is_user_online(user_id) -> bool
```

`InProcessConnectionManager` is used for the single-instance MVP. For horizontal scaling:

1. Implement a Redis Pub/Sub manager (publish on send, subscribe per instance, local fan-out).
2. Keep presence keys in Redis with TTL/heartbeats.
3. Use sticky sessions or Redis pub/sub only; no session state in process.
4. The rest of the chat service (persistence, authorisation, REST) is stateless.

## 9. Testing

Backend tests cover:

- authenticated and unauthenticated WebSocket handshakes,
- non-participant rejection,
- real-time delivery between two sockets,
- typing start/stop,
- read receipts,
- message persistence after disconnect and reconnect,
- malformed JSON / empty message errors,
- REST history, unread counts, membership and pagination,
- chat rate limiting.

Run: `cd backend && pytest tests/test_chat.py tests/test_ws_chat.py -q`.
