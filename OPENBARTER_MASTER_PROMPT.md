# MASTER DEVELOPMENT PROMPT: OPENBARTER

## 1. Project Overview

You are a senior full-stack software architect, UI/UX designer, backend engineer, database engineer, and DevOps engineer.

Your task is to design, architect, and implement a complete, production-minded MVP of a web application called **OpenBarter**.

OpenBarter is a hyperlocal peer-to-peer barter marketplace where users can exchange products they no longer need for products they actually want, without using money.

### Core concept

A user lists an unwanted product, specifies what they are looking for, and discovers other users who might be interested in exchanging products.

Example:

- User A has AAA batteries worth approximately ₹80.
- User A accidentally ordered AAA batteries instead of AA batteries.
- User A cannot return them and does not need them.
- User A lists the AAA batteries on OpenBarter.
- User A specifies that they are looking for AA batteries.
- User B has AA batteries and wants AAA batteries.
- User B sends an exchange request.
- Both users agree to the exchange.
- They communicate through OpenBarter's built-in chat.
- They arrange a physical handover.
- Both users confirm completion.

The platform must facilitate direct product-for-product exchanges.

**No monetary transactions, payment gateways, auctions, or cash adjustments in the initial MVP.**

## 2. Product Vision

Tagline:

"Exchange what you have for what you need."

The objective is to reduce waste, make unused products useful again, and create a community-driven local exchange ecosystem.

The application should feel like a modern marketplace, not a basic CRUD application.

Working name: OpenBarter.

Initial target: One city in India, configurable through application settings.

Currency for indicative product valuations: INR (₹).

Language: English initially.

Timezone: Asia/Kolkata.

## 3. Technology Stack

Use the following technologies.

### Frontend

- React.js
- TypeScript
- Vite
- Tailwind CSS
- React Router
- TanStack Query
- React Hook Form
- Zod
- Lucide React icons
- Axios or a properly configured Fetch API client

### Backend

- Python
- FastAPI
- Pydantic v2
- SQLAlchemy 2.x
- PostgreSQL
- Alembic
- JWT authentication
- Argon2 password hashing
- WebSockets for real-time messaging
- Pytest for testing

### Database

PostgreSQL.

Use UUID primary keys, foreign keys, database constraints, appropriate indexes, and transactions.

### Infrastructure

- Docker
- Docker Compose
- Environment-based configuration
- S3-compatible object storage for images
- GitHub Actions for CI/CD readiness

The application must run locally using Docker Compose.

Keep the architecture deployment-ready for Microsoft Azure.

Do not introduce microservices. Use a modular monolithic architecture.

## 4. Application Roles

Implement three roles:

### Guest
- Browse available products.
- Search products.
- Filter products.
- View public product details.
- View public user profiles.

Guests must authenticate before initiating exchanges or sending messages.

### Registered User
- Manage profile.
- Create product listings.
- Upload product images.
- Edit and archive listings.
- Browse products.
- Send exchange requests.
- Accept or reject exchange requests.
- Withdraw pending requests.
- Chat with other users.
- View active exchanges.
- Confirm completed exchanges.
- Submit reviews.
- Report listings or users.
- Receive notifications.

### Administrator
- Access admin dashboard.
- Manage users.
- Suspend accounts.
- Moderate product listings.
- Review reported products and users.
- Remove prohibited listings.
- Monitor exchange activity.
- Resolve reported incidents.

## 5. Frontend Requirements

Build a modern, responsive marketplace UI.

The design should be clean, minimal, trustworthy, and easy to navigate.

### Branding and design direction

Brand: OpenBarter.

Suggested visual direction:
- Deep forest green as primary brand color.
- Warm off-white backgrounds.
- Neutral grey surfaces.
- Subtle borders and shadows.
- Rounded cards.
- Clear typography.
- Minimal animations.
- Lucide icons.

Avoid excessive gradients, clutter, and generic dashboard aesthetics.

Create a consistent design system with reusable components, spacing, typography, colors, buttons, forms, cards, modals, and notifications.

The application must work on:
- Desktop.
- Laptop.
- Tablet.
- Mobile browsers.

### Required frontend pages

1. Landing page.
2. Explore marketplace.
3. Product details.
4. Create product listing.
5. Edit product listing.
6. Login.
7. Registration.
8. Forgot password.
9. User profile.
10. Edit profile.
11. User dashboard.
12. My listings.
13. Incoming exchange requests.
14. Outgoing exchange requests.
15. Active exchanges.
16. Completed exchanges.
17. Chat inbox.
18. Individual chat conversation.
19. Notifications.
20. Admin dashboard.
21. Report listing/user.
22. 404 page.

### Landing page

Include:
- OpenBarter branding.
- Hero section.
- Tagline.
- Search bar.
- Browse marketplace CTA.
- Create listing CTA.
- Featured listings.
- Product categories.
- How OpenBarter works.
- Benefits of exchanging products.
- Footer with legal and support links.

### Marketplace page

Display products in responsive cards.

Each card should show:
- Product image.
- Product title.
- Category.
- Condition.
- Indicative reference value.
- City and locality.
- Seller name.
- Exchange availability.

Implement:
- Search by product name.
- Category filtering.
- Condition filtering.
- City and locality filtering.
- Reference value range filtering.
- Pagination.
- Sorting by newest.

Only display available products by default.

### Product details page

Display:
- Image gallery.
- Product title.
- Description.
- Category.
- Condition.
- Indicative reference value.
- Owner information.
- City and locality.
- Date listed.
- What the owner wants in exchange.
- Related listings.
- Send Exchange Request button.

The owner must not be able to send an exchange request for their own listing.

### Create listing page

Required fields:
- Product title.
- Description.
- Category.
- Condition.
- Indicative reference value in INR (optional).
- City.
- Locality.
- What I am looking for.
- Product images.

Allow 1–5 product images.

Validate file types and sizes.

Support image preview, removal, and upload progress.

The indicative value is informational only and must never be presented as a selling price.

## 6. Product Categories

Create initial categories:

- Electronics.
- Books.
- Home and Kitchen.
- Clothing and Accessories.
- Furniture.
- Sports and Fitness.
- Toys and Games.
- Beauty and Personal Care.
- Mobile Accessories.
- Stationery.
- Other.

Allow administrators to manage categories.

## 7. Product Lifecycle

Implement these statuses:

- draft
- available
- reserved
- exchanged
- archived
- removed

Business rules:

- A product can have only one active exchange at a time.
- Only its owner can edit or archive it.
- Reserved products cannot be offered in new exchange requests.
- Exchanged products cannot be reused.
- Archived products must not appear in public marketplace discovery.
- Only administrators can remove inappropriate listings.

## 8. Exchange Management System

This is the central business feature.

Implement a direct one-to-one barter workflow.

### Exchange request process

1. User A views User B's product.
2. User A selects one of their own available products.
3. User A sends an exchange request.
4. User B receives a notification.
5. User B views the offered product.
6. User B accepts or rejects the request.
7. If accepted, both products become reserved.
8. An exchange record is created.
9. A conversation becomes available to both participants.
10. Users coordinate the physical handover.
11. Both users confirm that the handover is complete.
12. The exchange is marked completed.
13. Both products become exchanged.
14. Both users can review each other.

### Exchange request statuses

- pending
- accepted
- rejected
- withdrawn
- cancelled
- expired

### Exchange statuses

- in_progress
- completed
- cancelled
- disputed

### Critical concurrency requirements

Use database transactions and row-level locking.

When accepting a request:

- Lock both product records.
- Verify both products are still available.
- Verify product ownership.
- Verify request ownership.
- Ensure neither product participates in another active exchange.
- Reserve both products atomically.
- Accept the request.
- Create the exchange record.
- Expire or cancel competing pending requests involving the reserved products.
- Commit the transaction.

If any operation fails, roll back the transaction.

Never rely solely on frontend validation for exchange acceptance.

### Completion logic

Both participants must independently confirm the physical exchange.

The exchange must not be marked completed until both confirmations are recorded.

Provide cancellation and dispute functionality.

## 9. REAL-TIME CHAT SYSTEM — CORE MVP FEATURE

Implement a fully functional in-app messaging system.

Chat is an essential part of OpenBarter, not a placeholder or future enhancement.

Users must be able to communicate directly with each other regarding product exchanges.

### Chat objectives

Allow two users to discuss:

- Product condition.
- Product specifications.
- Exchange arrangements.
- Availability.
- Handover location.
- Handover date.
- Other exchange-related details.

### Chat creation rules

A conversation should be associated with an exchange request or an accepted exchange.

For MVP:
- Allow conversation access once an exchange request has been submitted.
- Only the two exchange participants can access the conversation.
- Conversations must be linked to the relevant exchange request.
- Do not allow users to initiate arbitrary unsolicited conversations with strangers.

When an exchange request is accepted, the same conversation should remain accessible through the active exchange.

### Chat inbox

Build a dedicated chat inbox page.

Display:
- Other participant's profile picture.
- Other participant's name.
- Related product or exchange.
- Latest message.
- Last message timestamp.
- Unread message count.
- Conversation status.

Sort conversations by most recent activity.

### Individual chat interface

Build a modern messaging interface.

Include:
- Message bubbles.
- Sender and receiver differentiation.
- Message timestamps.
- Text input.
- Send button.
- Enter-to-send support.
- Shift+Enter for new lines.
- Auto-scroll to the latest message.
- Loading states.
- Empty states.
- Error handling.
- Message history.
- Unread indicators.
- Read receipts.
- Typing indicators.

### Real-time communication

Use FastAPI WebSockets.

Implement:
- Authenticated WebSocket connections.
- Conversation membership validation.
- Real-time message delivery.
- Message persistence in PostgreSQL.
- Reconnection handling.
- Message history retrieval.
- Unread message counts.
- Read receipts.
- Typing indicators.
- Online/offline presence where practical.

WebSocket connections must validate authentication and conversation membership.

Never trust a conversation ID supplied by the client without checking authorization.

### Chat message database structure

Create a conversations table:

- id
- exchange_request_id
- created_at
- updated_at

Create a conversation_participants table:

- id
- conversation_id
- user_id
- joined_at
- last_read_at

Create a messages table:

- id
- conversation_id
- sender_id
- content
- message_type
- created_at
- edited_at
- deleted_at

For MVP, support text messages only.

Design the schema so image attachments can be introduced later.

### Chat REST APIs

GET /api/v1/conversations

Return the authenticated user's conversations.

GET /api/v1/conversations/{conversation_id}

Return conversation details.

GET /api/v1/conversations/{conversation_id}/messages

Retrieve paginated message history.

POST /api/v1/conversations/{conversation_id}/messages

Send a message through REST as a fallback.

POST /api/v1/conversations/{conversation_id}/read

Update read status.

GET /api/v1/conversations/unread-count

Return unread message count.

### WebSocket endpoint

/ws/chat/{conversation_id}

Example message payload:

{
  "type": "message",
  "content": "Would you be available to exchange tomorrow?"
}

Example server response:

{
  "type": "message",
  "message_id": "uuid",
  "conversation_id": "uuid",
  "sender_id": "uuid",
  "content": "Would you be available to exchange tomorrow?",
  "created_at": "ISO-8601 timestamp"
}

Additional event types:

- message
- message_read
- typing_start
- typing_stop
- user_online
- user_offline
- error

Persist messages before broadcasting them to connected participants.

Use database-backed message history. Do not use in-memory-only message storage.

For the initial single-instance deployment, an in-process connection manager is acceptable. Design an abstraction that can later use Redis Pub/Sub when multiple backend instances are deployed.

### Chat security

- Authenticate every WebSocket connection.
- Validate participant membership.
- Prevent unauthorized conversation access.
- Validate message length.
- Sanitize rendered message content.
- Rate-limit message sending.
- Prevent spoofing sender IDs.
- Restrict messages to conversation participants.
- Do not expose private contact information automatically.

Chat must continue to work after a user refreshes the browser or reconnects.

## 10. Notifications

Implement an in-app notification system.

Notification events:

- New exchange request.
- Exchange request accepted.
- Exchange request rejected.
- Exchange request withdrawn.
- New chat message.
- Exchange cancelled.
- Exchange completed.
- New review.
- Listing reported.

Include:
- Notification bell.
- Unread count.
- Notifications page.
- Mark as read.
- Mark all as read.
- Links to relevant products, requests, conversations, and exchanges.

Use database persistence.

Real-time notification delivery can use WebSockets.

## 11. User Profiles

Profile fields:

- Full name.
- Email.
- Phone number (optional).
- Profile picture.
- City.
- Locality.
- Bio (optional).
- Joined date.
- Completed exchange count.
- Average rating.

Public profiles must not reveal email addresses, phone numbers, or exact home addresses.

## 12. Reviews and Ratings

Allow reviews only after a successfully completed exchange.

Features:
- One review per participant per exchange.
- Rating from 1 to 5.
- Optional written feedback.
- Display average rating.
- Display review history.

Users must not review themselves.

## 13. Reporting and Moderation

Users should be able to report:

- Products.
- Users.
- Inappropriate chat behavior.
- Suspicious exchange activity.

Report reasons:

- Spam.
- Misleading product description.
- Prohibited item.
- Fraud or suspicious activity.
- Harassment.
- Other.

Administrators must be able to review reports and take action.

Include basic prohibited-product rules and moderation controls.

## 14. Database Design

Use PostgreSQL with SQLAlchemy 2.x.

Create these tables:

1. users
2. categories
3. products
4. product_images
5. exchange_requests
6. exchanges
7. conversations
8. conversation_participants
9. messages
10. notifications
11. reviews
12. reports
13. refresh_sessions

Use UUID primary keys.

Use foreign keys and database constraints.

Add indexes for:
- Product city and status.
- Product owner.
- Product category.
- Exchange request status.
- Conversation participants.
- Conversation last activity.
- Message conversation and timestamp.
- Notification user and read status.

Use Alembic migrations.

Do not create tables automatically at application startup in production.

Add appropriate cascade and deletion policies. Preserve completed exchange history and messages when users deactivate accounts.

## 15. Backend Project Architecture

Use a modular monolithic architecture.

Suggested structure:

backend/
  app/
    main.py
    core/
      config.py
      database.py
      security.py
      websocket_manager.py
    modules/
      auth/
        router.py
        models.py
        schemas.py
        service.py
      users/
        router.py
        models.py
        schemas.py
        service.py
      categories/
        router.py
        models.py
        schemas.py
        service.py
      products/
        router.py
        models.py
        schemas.py
        service.py
      exchanges/
        router.py
        models.py
        schemas.py
        service.py
      chat/
        router.py
        models.py
        schemas.py
        service.py
        websocket.py
      notifications/
        router.py
        models.py
        schemas.py
        service.py
      reviews/
        router.py
        models.py
        schemas.py
        service.py
      moderation/
        router.py
        models.py
        schemas.py
        service.py
    common/
      dependencies.py
      exceptions.py
      permissions.py
      pagination.py
    tests/
  alembic/
  requirements.txt
  Dockerfile

Each module must separate routing, validation, database models, and business logic.

Use dependency injection for database sessions and authenticated users.

Avoid putting all business logic in API route handlers.

## 16. API Design

Use REST APIs under:

/api/v1

Authentication:

POST /auth/register
POST /auth/login
POST /auth/refresh
POST /auth/logout
POST /auth/verify-email
POST /auth/forgot-password
POST /auth/reset-password

Users:

GET /users/me
PATCH /users/me
GET /users/{user_id}
GET /users/{user_id}/products

Products:

POST /products
GET /products
GET /products/{product_id}
PATCH /products/{product_id}
DELETE /products/{product_id}
POST /products/{product_id}/images
DELETE /products/{product_id}/images/{image_id}

Exchange requests:

POST /exchange-requests
GET /exchange-requests/incoming
GET /exchange-requests/outgoing
GET /exchange-requests/{request_id}
POST /exchange-requests/{request_id}/accept
POST /exchange-requests/{request_id}/reject
POST /exchange-requests/{request_id}/withdraw

Exchanges:

GET /exchanges
GET /exchanges/{exchange_id}
POST /exchanges/{exchange_id}/confirm
POST /exchanges/{exchange_id}/cancel
POST /exchanges/{exchange_id}/dispute

Chat:

GET /conversations
GET /conversations/{conversation_id}
GET /conversations/{conversation_id}/messages
POST /conversations/{conversation_id}/messages
POST /conversations/{conversation_id}/read
GET /conversations/unread-count

Notifications:

GET /notifications
PATCH /notifications/{notification_id}/read
POST /notifications/read-all

Reviews:

POST /exchanges/{exchange_id}/reviews
GET /users/{user_id}/reviews

Reports:

POST /reports
GET /admin/reports
PATCH /admin/reports/{report_id}

Use proper HTTP status codes and consistent error response formats.

Document all endpoints in FastAPI Swagger.

## 17. Image Storage

Use S3-compatible object storage.

Requirements:
- Product image uploads.
- Profile image uploads.
- File type validation.
- Maximum file size validation.
- Image URL storage in PostgreSQL.
- Secure upload mechanism.
- Image deletion when appropriate.
- Image optimization and thumbnails where practical.

Do not store image binaries in PostgreSQL.

## 18. Search and Discovery

Implement database-backed search.

Support:
- Product title search.
- Description search.
- Category filters.
- Condition filters.
- City filters.
- Locality filters.
- Reference value filters.
- Pagination.
- Newest-first sorting.

Use PostgreSQL search capabilities initially.

Do not introduce Elasticsearch or other search infrastructure for the MVP.

Only show active available products by default.

## 19. Dashboard Requirements

The registered user dashboard should display:

- Total active listings.
- Incoming requests.
- Outgoing requests.
- Active exchanges.
- Completed exchanges.
- Unread messages.
- Recent activity.

Include navigation to:
- My listings.
- Exchange requests.
- Active exchanges.
- Completed exchanges.
- Chat inbox.
- Notifications.
- Profile settings.

## 20. Security Requirements

Implement:

- Argon2 password hashing.
- Short-lived access tokens.
- Refresh-token rotation and revocation.
- Secure authentication cookie strategy where appropriate.
- Authorization checks on all private endpoints.
- WebSocket authentication.
- CORS restrictions.
- Input validation.
- SQL injection protection.
- XSS protection.
- CSRF protection when using cookie-based authentication.
- Rate limiting.
- Secure image upload validation.
- Environment-based secrets.
- Audit logging for sensitive administrative operations.

Never hardcode credentials, tokens, or secret keys.

Never expose passwords or sensitive information in logs.

## 21. Testing Requirements

Use Pytest for backend testing and Vitest for frontend testing.

### Authentication tests
- Registration.
- Login.
- Invalid credentials.
- Duplicate email.
- Expired token.
- Refresh token revocation.
- Unauthorized access.

### Product tests
- Create listing.
- Edit listing.
- Delete/archive listing.
- Upload images.
- Search products.
- Filter by city.
- Prevent unauthorized editing.
- Prevent owners from exchanging their own products.

### Exchange tests
- Submit exchange request.
- Accept request.
- Reject request.
- Withdraw request.
- Prevent duplicate requests.
- Prevent double reservation.
- Verify product ownership.
- Verify both completion confirmations.
- Verify cancellation behavior.

### Chat tests
- Authenticated WebSocket connection.
- Unauthorized WebSocket connection.
- Conversation membership.
- Message persistence.
- Real-time message delivery.
- Message history retrieval.
- Read receipts.
- Unread count.
- Reconnection.
- Rate limiting.

### Integration tests

Test the complete journey:

1. User A registers.
2. User B registers.
3. User A lists AAA batteries.
4. User B lists AA batteries.
5. User B sends an exchange request.
6. User A receives a notification.
7. Both users access the conversation.
8. User A and User B exchange messages.
9. User A accepts the request.
10. Both listings become reserved.
11. Both users confirm the exchange.
12. Both listings become exchanged.
13. Both users submit reviews.

## 22. Docker and Local Development

Create:

docker-compose.yml

Services:

- frontend
- backend
- postgres

Configure persistent PostgreSQL storage.

Use health checks and service dependencies.

Create:

- backend Dockerfile.
- frontend Dockerfile.
- .env.example.
- .gitignore.
- README.md.

The developer should be able to start the complete application with:

docker compose up --build

Provide database migration instructions.

Provide instructions for creating the initial administrator account.

Provide sample seed data and demo users for local development only.

Never commit actual secrets or production credentials.

## 23. Deployment Readiness

Prepare the application for deployment to Microsoft Azure.

Keep the deployment architecture flexible enough to support:

- Azure App Service or Azure Container Apps.
- Managed PostgreSQL.
- Azure Blob Storage.
- Azure Key Vault.
- GitHub Actions.

For production:
- Use HTTPS.
- Configure environment variables securely.
- Configure database backups.
- Configure application logging.
- Configure health endpoints.
- Use secure CORS origins.
- Configure monitoring.
- Support graceful application shutdown.

Do not require an Azure subscription to run the application locally.

## 24. Documentation

Create these documents:

README.md
docs/PRD.md
docs/ARCHITECTURE.md
docs/DATABASE.md
docs/API.md
docs/CHAT_SYSTEM.md
docs/DEPLOYMENT.md
docs/DEVELOPMENT_GUIDE.md

Documentation must include:
- Project overview.
- Architecture diagram.
- Database ER diagram.
- API reference.
- Chat/WebSocket protocol.
- Installation instructions.
- Environment variables.
- Migration instructions.
- Testing instructions.
- Deployment instructions.
- Known limitations.

## 25. Development Workflow and Execution Instructions

Do not simply generate a project skeleton and claim the application is complete.

Actually implement the application.

Follow this sequence:

### Phase 1: Planning and foundation
- Inspect the existing repository.
- Prepare implementation plan.
- Initialize frontend and backend.
- Configure Docker.
- Configure PostgreSQL.
- Implement SQLAlchemy models.
- Implement Alembic migrations.
- Verify the application starts.

### Phase 2: Authentication and users
- Implement registration.
- Implement login.
- Implement authentication and authorization.
- Implement profiles.
- Write tests.

### Phase 3: Marketplace
- Implement categories.
- Implement product CRUD.
- Implement image storage.
- Implement discovery and filtering.
- Build marketplace UI.
- Write tests.

### Phase 4: Exchange engine
- Implement exchange requests.
- Implement acceptance and rejection.
- Implement transactional product reservation.
- Implement dual confirmation.
- Implement exchange history.
- Write integration tests.

### Phase 5: Real-time chat
- Implement conversations.
- Implement message persistence.
- Implement WebSocket authentication.
- Implement real-time delivery.
- Implement read receipts.
- Implement typing indicators.
- Build chat inbox and messaging UI.
- Write WebSocket tests.

### Phase 6: Notifications and moderation
- Implement notifications.
- Implement reviews.
- Implement reports.
- Implement admin dashboard.

### Phase 7: Finalization
- Complete frontend integration.
- Test responsive design.
- Run backend tests.
- Run frontend tests.
- Verify Docker setup.
- Complete documentation.
- Prepare deployment configuration.

## 26. Important Rules for the Coding Agent

1. Write clean, readable, maintainable code.
2. Use proper type annotations.
3. Follow established React and FastAPI conventions.
4. Avoid unnecessary dependencies.
5. Do not use mock data as a substitute for working backend functionality.
6. Do not create nonfunctional buttons.
7. Do not leave placeholder APIs for core functionality.
8. Do not hardcode user IDs.
9. Do not trust frontend authorization.
10. Use database transactions for exchange operations.
11. Persist all chat messages.
12. Authenticate WebSocket connections.
13. Handle loading, empty, success, and error states.
14. Keep frontend and backend responsibilities separate.
15. Do not introduce unnecessary microservices.
16. Write tests alongside implementation.
17. Update documentation when implementation changes.
18. Do not silently ignore errors.
19. Never claim a feature is complete without verifying it.
20. If requirements are ambiguous, document the assumption and choose the simplest safe implementation.

When working in an existing repository, preserve useful existing code and avoid unnecessary rewrites.

When encountering an implementation issue, investigate the cause and fix it instead of hiding it.

If a task is too large for one execution session, maintain a DEVELOPMENT_PROGRESS.md file containing completed tasks, outstanding tasks, decisions, known issues, and exact next steps. Continue from that file in subsequent sessions.

## 27. Definition of Done

OpenBarter MVP is considered complete only when:

- Users can register and log in.
- Users can create and manage listings.
- Users can discover products within their city.
- Users can submit direct exchange requests.
- Owners can accept or reject requests.
- Products are reserved safely.
- Both users can communicate through real-time chat.
- Chat messages persist after page refresh.
- Users receive notifications.
- Both parties can confirm completed exchanges.
- Users can review each other.
- Administrators can moderate listings and reports.
- The frontend is responsive.
- Backend and frontend tests pass.
- Docker Compose runs the complete application.
- Documentation is available.
- The project is ready for production deployment after environment-specific configuration and security review.

## FINAL INSTRUCTION

Start by inspecting the repository and producing a concise implementation plan.

Then begin implementing Phase 1.

Do not stop after producing architecture diagrams or code snippets.

Build the actual working OpenBarter application incrementally, verify each phase, and maintain DEVELOPMENT_PROGRESS.md so development can continue reliably across sessions.

Prioritize a functional, secure, maintainable MVP over unnecessary complexity.

The final result should be a working hyperlocal barter marketplace with a complete product-exchange lifecycle and integrated real-time chat.
