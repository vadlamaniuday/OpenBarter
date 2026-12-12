from datetime import timedelta
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.common.exceptions import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
)
from app.core.config import settings
from app.core.security import utcnow
from app.modules.chat.models import Conversation, ConversationParticipant
from app.modules.exchanges.models import (
    Exchange,
    ExchangeRequest,
    ExchangeRequestStatus,
    ExchangeStatus,
)
from app.modules.exchanges.schemas import (
    ExchangeCounts,
    ExchangeOut,
    ExchangeRequestCreate,
    ExchangeRequestOut,
)
from app.modules.notifications.models import NotificationType
from app.modules.notifications import service as notifications
from app.modules.products.models import Product, ProductStatus
from app.modules.products.service import product_brief
from app.modules.reviews.models import Review
from app.modules.users.models import User, UserRole
from app.modules.users.service import user_summary

REQUEST_OPTIONS = (
    joinedload(ExchangeRequest.requester),
    joinedload(ExchangeRequest.owner),
    joinedload(ExchangeRequest.offered_product).selectinload(Product.images),
    joinedload(ExchangeRequest.requested_product).selectinload(Product.images),
    joinedload(ExchangeRequest.conversation),
    joinedload(ExchangeRequest.exchange),
)

EXCHANGE_OPTIONS = (
    joinedload(Exchange.owner),
    joinedload(Exchange.requester),
    joinedload(Exchange.product_a).selectinload(Product.images),
    joinedload(Exchange.product_b).selectinload(Product.images),
    joinedload(Exchange.exchange_request).joinedload(ExchangeRequest.conversation),
)


def serialize_request(request: ExchangeRequest) -> ExchangeRequestOut:
    conversation = request.__dict__.get("conversation")
    exchange = request.__dict__.get("exchange")
    return ExchangeRequestOut(
        id=request.id,
        status=request.status,
        message=request.message,
        requester=user_summary(request.requester),
        owner=user_summary(request.owner),
        offered_product=product_brief(request.offered_product),
        requested_product=product_brief(request.requested_product),
        conversation_id=conversation.id if conversation else None,
        exchange_id=exchange.id if exchange else None,
        created_at=request.created_at,
        responded_at=request.responded_at,
        expires_at=request.expires_at,
    )


def serialize_exchange(
    exchange: Exchange, my_review_submitted: bool = False
) -> ExchangeOut:
    request = exchange.exchange_request
    conversation = request.__dict__.get("conversation") if request else None
    return ExchangeOut(
        id=exchange.id,
        exchange_request_id=exchange.exchange_request_id,
        status=exchange.status,
        owner=user_summary(exchange.owner),
        requester=user_summary(exchange.requester),
        product_a=product_brief(exchange.product_a),
        product_b=product_brief(exchange.product_b),
        conversation_id=conversation.id if conversation else None,
        owner_confirmed_at=exchange.owner_confirmed_at,
        requester_confirmed_at=exchange.requester_confirmed_at,
        completed_at=exchange.completed_at,
        cancelled_at=exchange.cancelled_at,
        dispute_reason=exchange.dispute_reason,
        created_at=exchange.created_at,
        my_review_submitted=my_review_submitted,
    )


async def _load_request(db: AsyncSession, request_id: UUID) -> ExchangeRequest:
    result = await db.execute(
        select(ExchangeRequest).where(ExchangeRequest.id == request_id).options(*REQUEST_OPTIONS)
    )
    request = result.unique().scalar_one_or_none()
    if request is None:
        raise NotFoundError("Exchange request not found")
    return request


async def _load_exchange(db: AsyncSession, exchange_id: UUID) -> Exchange:
    result = await db.execute(
        select(Exchange).where(Exchange.id == exchange_id).options(*EXCHANGE_OPTIONS)
    )
    exchange = result.unique().scalar_one_or_none()
    if exchange is None:
        raise NotFoundError("Exchange not found")
    return exchange


async def _active_exchange_exists(db: AsyncSession, product_ids: list[UUID]) -> bool:
    found = await db.scalar(
        select(Exchange.id).where(
            Exchange.status.in_([ExchangeStatus.in_progress, ExchangeStatus.disputed]),
            or_(
                Exchange.product_a_id.in_(product_ids),
                Exchange.product_b_id.in_(product_ids),
            ),
        )
    )
    return found is not None


async def create_exchange_request(
    db: AsyncSession, requester: User, payload: ExchangeRequestCreate
) -> ExchangeRequest:
    if payload.offered_product_id == payload.requested_product_id:
        raise BadRequestError("You cannot exchange a listing with itself")

    product_ids = sorted([payload.offered_product_id, payload.requested_product_id])
    result = await db.execute(
        select(Product)
        .where(Product.id.in_(product_ids))
        .order_by(Product.id)
        .with_for_update()
    )
    products = {product.id: product for product in result.scalars().all()}
    offered = products.get(payload.offered_product_id)
    requested = products.get(payload.requested_product_id)
    if offered is None or requested is None:
        raise NotFoundError("One of the listings could not be found")

    if offered.owner_id != requester.id:
        raise ForbiddenError("You can only offer your own listings")
    if requested.owner_id == requester.id:
        raise BadRequestError("You cannot request an exchange for your own listing")
    if offered.status != ProductStatus.available:
        raise BadRequestError("Your offered listing is not available for exchange")
    if requested.status != ProductStatus.available:
        raise BadRequestError("That listing is not available for exchange")
    if await _active_exchange_exists(db, [offered.id, requested.id]):
        raise ConflictError("One of these listings is already part of an active exchange")

    duplicate = await db.scalar(
        select(ExchangeRequest.id).where(
            ExchangeRequest.requester_id == requester.id,
            ExchangeRequest.requested_product_id == requested.id,
            ExchangeRequest.status == ExchangeRequestStatus.pending,
        )
    )
    if duplicate:
        raise ConflictError(
            "You already have a pending request for this listing", "duplicate_request"
        )

    request = ExchangeRequest(
        requester_id=requester.id,
        owner_id=requested.owner_id,
        offered_product_id=offered.id,
        requested_product_id=requested.id,
        message=payload.message,
        status=ExchangeRequestStatus.pending,
        expires_at=utcnow() + timedelta(days=settings.exchange_request_expiry_days),
    )
    db.add(request)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise ConflictError(
            "You already have a pending request for this listing", "duplicate_request"
        ) from exc

    conversation = Conversation(exchange_request_id=request.id)
    db.add(conversation)
    await db.flush()
    db.add_all(
        [
            ConversationParticipant(conversation_id=conversation.id, user_id=requester.id),
            ConversationParticipant(conversation_id=conversation.id, user_id=requested.owner_id),
        ]
    )
    await db.flush()

    await notifications.create_notification(
        db,
        user_id=requested.owner_id,
        type=NotificationType.exchange_request_new,
        title=f"New exchange request for “{requested.title}”",
        body=f"{requester.full_name} wants to exchange {offered.title} for your listing.",
        link="/dashboard/requests/incoming",
        data={"exchange_request_id": str(request.id)},
    )
    return await _load_request(db, request.id)


async def _get_locked_request(db: AsyncSession, request_id: UUID) -> ExchangeRequest:
    request = await db.scalar(
        select(ExchangeRequest)
        .where(ExchangeRequest.id == request_id)
        .with_for_update()
    )
    if request is None:
        raise NotFoundError("Exchange request not found")
    return request


async def get_request_for_user(
    db: AsyncSession, request_id: UUID, user: User
) -> ExchangeRequest:
    request = await _load_request(db, request_id)
    if (
        user.id not in {request.requester_id, request.owner_id}
        and user.role != UserRole.admin
    ):
        raise NotFoundError("Exchange request not found")
    return request


async def list_requests(
    db: AsyncSession,
    user: User,
    *,
    direction: str,
    status_filter: ExchangeRequestStatus | None,
    page: int,
    page_size: int,
) -> tuple[list[ExchangeRequestOut], int]:
    await expire_stale_requests(db)
    conditions = []
    if direction == "incoming":
        conditions.append(ExchangeRequest.owner_id == user.id)
    elif direction == "outgoing":
        conditions.append(ExchangeRequest.requester_id == user.id)
    else:
        conditions.append(
            or_(ExchangeRequest.owner_id == user.id, ExchangeRequest.requester_id == user.id)
        )
    if status_filter:
        conditions.append(ExchangeRequest.status == status_filter)

    total = int(
        await db.scalar(
            select(func.count()).select_from(ExchangeRequest).where(*conditions)
        )
        or 0
    )
    result = await db.execute(
        select(ExchangeRequest)
        .where(*conditions)
        .options(*REQUEST_OPTIONS)
        .order_by(ExchangeRequest.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return [serialize_request(item) for item in result.unique().scalars().all()], total


async def accept_request(
    db: AsyncSession, request_id: UUID, actor: User
) -> Exchange:
    # Lock ordering matters: always acquire product locks first, in a stable
    # order, then the request row. Locking the request first allows two
    # competing acceptances to deadlock while expiring each other's requests.
    request = await db.scalar(
        select(ExchangeRequest).where(ExchangeRequest.id == request_id)
    )
    if request is None:
        raise NotFoundError("Exchange request not found")
    if request.status != ExchangeRequestStatus.pending:
        raise ConflictError("This request is no longer pending", "request_not_pending")
    if request.owner_id != actor.id:
        raise ForbiddenError("Only the listing owner can accept this request")

    product_ids = sorted([request.offered_product_id, request.requested_product_id])
    result = await db.execute(
        select(Product)
        .where(Product.id.in_(product_ids))
        .order_by(Product.id)
        .with_for_update()
    )
    products = {product.id: product for product in result.scalars().all()}
    offered = products.get(request.offered_product_id)
    requested = products.get(request.requested_product_id)
    if offered is None or requested is None:
        raise BadRequestError("One of the listings no longer exists")
    if offered.owner_id != request.requester_id:
        raise BadRequestError("The offered listing no longer belongs to the requester")
    if requested.owner_id != request.owner_id:
        raise BadRequestError("The requested listing ownership changed")
    if offered.status != ProductStatus.available or requested.status != ProductStatus.available:
        raise ConflictError(
            "One of the listings is no longer available. This request cannot be accepted.",
            "listing_unavailable",
        )
    if await _active_exchange_exists(db, product_ids):
        raise ConflictError(
            "One of the listings already has an active exchange", "listing_reserved"
        )

    # Re-read the request now that the products are locked; a competing
    # transaction that involved the same products has been serialized away.
    request = await db.scalar(
        select(ExchangeRequest)
        .where(ExchangeRequest.id == request_id)
        .with_for_update()
    )
    if request is None or request.status != ExchangeRequestStatus.pending:
        raise ConflictError("This request is no longer pending", "request_not_pending")

    now = utcnow()
    offered.status = ProductStatus.reserved
    requested.status = ProductStatus.reserved
    request.status = ExchangeRequestStatus.accepted
    request.responded_at = now

    exchange = Exchange(
        exchange_request_id=request.id,
        product_a_id=requested.id,
        product_b_id=offered.id,
        owner_id=request.owner_id,
        requester_id=request.requester_id,
        status=ExchangeStatus.in_progress,
    )
    db.add(exchange)

    competing = await db.execute(
        select(ExchangeRequest)
        .where(
            ExchangeRequest.id != request.id,
            ExchangeRequest.status == ExchangeRequestStatus.pending,
            or_(
                ExchangeRequest.offered_product_id.in_(product_ids),
                ExchangeRequest.requested_product_id.in_(product_ids),
            ),
        )
    )
    for other in competing.scalars().all():
        other.status = ExchangeRequestStatus.expired
        other.responded_at = now
        await notifications.create_notification(
            db,
            user_id=other.requester_id,
            type=NotificationType.exchange_request_rejected,
            title="An exchange request expired",
            body="A listing involved in your request was reserved by another exchange.",
            link="/dashboard/requests/outgoing",
            data={"exchange_request_id": str(other.id)},
        )

    await db.flush()
    conversation = await db.scalar(
        select(Conversation).where(Conversation.exchange_request_id == request.id)
    )
    await notifications.create_notification(
        db,
        user_id=request.requester_id,
        type=NotificationType.exchange_request_accepted,
        title="Your exchange request was accepted",
        body=f"{actor.full_name} accepted your exchange. Coordinate the handover in chat.",
        link=f"/chat/{conversation.id}" if conversation else "/dashboard/exchanges/active",
        data={"exchange_request_id": str(request.id), "exchange_id": str(exchange.id)},
    )
    return await _load_exchange(db, exchange.id)


async def reject_request(
    db: AsyncSession, request_id: UUID, actor: User
) -> ExchangeRequest:
    request = await _get_locked_request(db, request_id)
    if request.status != ExchangeRequestStatus.pending:
        raise ConflictError("This request is no longer pending", "request_not_pending")
    if request.owner_id != actor.id:
        raise ForbiddenError("Only the listing owner can reject this request")
    request.status = ExchangeRequestStatus.rejected
    request.responded_at = utcnow()
    await db.flush()
    await notifications.create_notification(
        db,
        user_id=request.requester_id,
        type=NotificationType.exchange_request_rejected,
        title="Your exchange request was declined",
        body=f"{actor.full_name} declined your exchange request.",
        link="/dashboard/requests/outgoing",
        data={"exchange_request_id": str(request.id)},
    )
    return await _load_request(db, request.id)


async def withdraw_request(
    db: AsyncSession, request_id: UUID, actor: User
) -> ExchangeRequest:
    request = await _get_locked_request(db, request_id)
    if request.status != ExchangeRequestStatus.pending:
        raise ConflictError("This request is no longer pending", "request_not_pending")
    if request.requester_id != actor.id:
        raise ForbiddenError("Only the requester can withdraw this request")
    request.status = ExchangeRequestStatus.withdrawn
    request.responded_at = utcnow()
    await db.flush()
    await notifications.create_notification(
        db,
        user_id=request.owner_id,
        type=NotificationType.exchange_request_withdrawn,
        title="An exchange request was withdrawn",
        body=f"{actor.full_name} withdrew their exchange request.",
        link="/dashboard/requests/incoming",
        data={"exchange_request_id": str(request.id)},
    )
    return await _load_request(db, request.id)


async def expire_stale_requests(db: AsyncSession) -> int:
    now = utcnow()
    result = await db.execute(
        select(ExchangeRequest)
        .where(
            ExchangeRequest.status == ExchangeRequestStatus.pending,
            ExchangeRequest.expires_at.is_not(None),
            ExchangeRequest.expires_at < now,
        )
        .with_for_update(skip_locked=True)
    )
    requests = result.scalars().all()
    for request in requests:
        request.status = ExchangeRequestStatus.expired
        request.responded_at = now
        await notifications.create_notification(
            db,
            user_id=request.requester_id,
            type=NotificationType.exchange_request_rejected,
            title="An exchange request expired",
            body="The request was not answered in time. You can send a new one.",
            link="/dashboard/requests/outgoing",
            data={"exchange_request_id": str(request.id)},
        )
    if requests:
        await db.flush()
    return len(requests)


async def _my_reviewed_exchange_ids(
    db: AsyncSession, user_id: UUID, exchange_ids: list[UUID]
) -> set[UUID]:
    if not exchange_ids:
        return set()
    result = await db.execute(
        select(Review.exchange_id).where(
            Review.reviewer_id == user_id, Review.exchange_id.in_(exchange_ids)
        )
    )
    return set(result.scalars().all())


async def get_exchange_for_user(db: AsyncSession, exchange_id: UUID, user: User) -> Exchange:
    exchange = await _load_exchange(db, exchange_id)
    if (
        user.id not in {exchange.owner_id, exchange.requester_id}
        and user.role != UserRole.admin
    ):
        raise NotFoundError("Exchange not found")
    return exchange


async def list_exchanges(
    db: AsyncSession,
    user: User,
    *,
    statuses: list[ExchangeStatus] | None,
    page: int,
    page_size: int,
) -> tuple[list[ExchangeOut], int]:
    conditions = [
        or_(Exchange.owner_id == user.id, Exchange.requester_id == user.id)
    ]
    if statuses:
        conditions.append(Exchange.status.in_(statuses))
    total = int(
        await db.scalar(select(func.count()).select_from(Exchange).where(*conditions)) or 0
    )
    result = await db.execute(
        select(Exchange)
        .where(*conditions)
        .options(*EXCHANGE_OPTIONS)
        .order_by(Exchange.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    exchanges = result.unique().scalars().all()
    reviewed = await _my_reviewed_exchange_ids(
        db, user.id, [exchange.id for exchange in exchanges]
    )
    return [
        serialize_exchange(exchange, exchange.id in reviewed) for exchange in exchanges
    ], total


async def confirm_exchange(
    db: AsyncSession, exchange_id: UUID, actor: User
) -> Exchange:
    exchange = await db.scalar(
        select(Exchange).where(Exchange.id == exchange_id).with_for_update()
    )
    if exchange is None:
        raise NotFoundError("Exchange not found")
    if actor.id not in {exchange.owner_id, exchange.requester_id}:
        raise NotFoundError("Exchange not found")
    if exchange.status != ExchangeStatus.in_progress:
        raise ConflictError("This exchange can no longer be confirmed")

    now = utcnow()
    if actor.id == exchange.owner_id:
        if exchange.owner_confirmed_at is None:
            exchange.owner_confirmed_at = now
    else:
        if exchange.requester_confirmed_at is None:
            exchange.requester_confirmed_at = now

    if exchange.owner_confirmed_at and exchange.requester_confirmed_at:
        product_ids = sorted([exchange.product_a_id, exchange.product_b_id])
        products = await db.execute(
            select(Product).where(Product.id.in_(product_ids)).order_by(Product.id)
        )
        for product in products.scalars().all():
            product.status = ProductStatus.exchanged
        exchange.status = ExchangeStatus.completed
        exchange.completed_at = now
        other_id = (
            exchange.requester_id
            if actor.id == exchange.owner_id
            else exchange.owner_id
        )
        await notifications.create_notification(
            db,
            user_id=other_id,
            type=NotificationType.exchange_completed,
            title="Exchange completed",
            body="Both parties confirmed the handover. You can now leave a review.",
            link=f"/exchanges/{exchange.id}",
            data={"exchange_id": str(exchange.id)},
        )
        await notifications.create_notification(
            db,
            user_id=actor.id,
            type=NotificationType.exchange_completed,
            title="Exchange completed",
            body="Thanks for confirming. You can now leave a review.",
            link=f"/exchanges/{exchange.id}",
            data={"exchange_id": str(exchange.id)},
        )
    else:
        other_id = (
            exchange.requester_id
            if actor.id == exchange.owner_id
            else exchange.owner_id
        )
        await notifications.create_notification(
            db,
            user_id=other_id,
            type=NotificationType.exchange_completed,
            title="Handover confirmation needed",
            body=f"{actor.full_name} confirmed the handover. Confirm your side to complete the exchange.",
            link=f"/exchanges/{exchange.id}",
            data={"exchange_id": str(exchange.id)},
        )
    await db.flush()
    return await _load_exchange(db, exchange.id)


async def cancel_exchange(
    db: AsyncSession, exchange_id: UUID, actor: User
) -> Exchange:
    exchange = await db.scalar(
        select(Exchange).where(Exchange.id == exchange_id).with_for_update()
    )
    if exchange is None or actor.id not in {exchange.owner_id, exchange.requester_id}:
        raise NotFoundError("Exchange not found")
    if exchange.status != ExchangeStatus.in_progress:
        raise ConflictError("Only in-progress exchanges can be cancelled")

    product_ids = sorted([exchange.product_a_id, exchange.product_b_id])
    products = await db.execute(
        select(Product).where(Product.id.in_(product_ids)).order_by(Product.id).with_for_update()
    )
    for product in products.scalars().all():
        if product.status == ProductStatus.reserved:
            product.status = ProductStatus.available
    exchange.status = ExchangeStatus.cancelled
    exchange.cancelled_at = utcnow()
    exchange.cancelled_by_id = actor.id
    request = await db.get(ExchangeRequest, exchange.exchange_request_id)
    if request is not None:
        request.status = ExchangeRequestStatus.cancelled
    other_id = (
        exchange.requester_id if actor.id == exchange.owner_id else exchange.owner_id
    )
    await notifications.create_notification(
        db,
        user_id=other_id,
        type=NotificationType.exchange_cancelled,
        title="Exchange cancelled",
        body=f"{actor.full_name} cancelled the exchange. The listings are available again.",
        link=f"/exchanges/{exchange.id}",
        data={"exchange_id": str(exchange.id)},
    )
    await db.flush()
    return await _load_exchange(db, exchange.id)


async def dispute_exchange(
    db: AsyncSession, exchange_id: UUID, actor: User, reason: str
) -> Exchange:
    exchange = await db.scalar(
        select(Exchange).where(Exchange.id == exchange_id).with_for_update()
    )
    if exchange is None or actor.id not in {exchange.owner_id, exchange.requester_id}:
        raise NotFoundError("Exchange not found")
    if exchange.status != ExchangeStatus.in_progress:
        raise ConflictError("Only in-progress exchanges can be disputed")
    exchange.status = ExchangeStatus.disputed
    exchange.dispute_reason = reason
    other_id = (
        exchange.requester_id if actor.id == exchange.owner_id else exchange.owner_id
    )
    await notifications.create_notification(
        db,
        user_id=other_id,
        type=NotificationType.exchange_disputed,
        title="An exchange was reported",
        body=f"{actor.full_name} raised an issue with your exchange. An administrator will review it.",
        link=f"/exchanges/{exchange.id}",
        data={"exchange_id": str(exchange.id)},
    )
    await db.flush()
    return await _load_exchange(db, exchange.id)


async def summary_counts(db: AsyncSession, user: User) -> ExchangeCounts:
    incoming = int(
        await db.scalar(
            select(func.count())
            .select_from(ExchangeRequest)
            .where(
                ExchangeRequest.owner_id == user.id,
                ExchangeRequest.status == ExchangeRequestStatus.pending,
            )
        )
        or 0
    )
    outgoing = int(
        await db.scalar(
            select(func.count())
            .select_from(ExchangeRequest)
            .where(
                ExchangeRequest.requester_id == user.id,
                ExchangeRequest.status == ExchangeRequestStatus.pending,
            )
        )
        or 0
    )
    active = int(
        await db.scalar(
            select(func.count())
            .select_from(Exchange)
            .where(
                or_(Exchange.owner_id == user.id, Exchange.requester_id == user.id),
                Exchange.status.in_([ExchangeStatus.in_progress, ExchangeStatus.disputed]),
            )
        )
        or 0
    )
    completed = int(
        await db.scalar(
            select(func.count())
            .select_from(Exchange)
            .where(
                or_(Exchange.owner_id == user.id, Exchange.requester_id == user.id),
                Exchange.status == ExchangeStatus.completed,
            )
        )
        or 0
    )
    from app.modules.chat.models import ConversationParticipant, Message

    unread = int(
        await db.scalar(
            select(func.count())
            .select_from(Message)
            .join(
                ConversationParticipant,
                ConversationParticipant.conversation_id == Message.conversation_id,
            )
            .where(
                ConversationParticipant.user_id == user.id,
                Message.sender_id != user.id,
                Message.deleted_at.is_(None),
                or_(
                    ConversationParticipant.last_read_at.is_(None),
                    Message.created_at > ConversationParticipant.last_read_at,
                ),
            )
        )
        or 0
    )
    listings = int(
        await db.scalar(
            select(func.count())
            .select_from(Product)
            .where(Product.owner_id == user.id, Product.status == ProductStatus.available)
        )
        or 0
    )
    return ExchangeCounts(
        incoming_pending=incoming,
        outgoing_pending=outgoing,
        active=active,
        completed=completed,
        unread_messages=unread,
        active_listings=listings,
    )
