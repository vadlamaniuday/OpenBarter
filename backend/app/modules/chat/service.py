from datetime import datetime
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.common.exceptions import AppError, NotFoundError
from app.core.config import settings
from app.core.rate_limit import rate_limiter
from app.core.security import utcnow
from app.core.websocket_manager import manager
from app.modules.chat.models import (
    Conversation,
    ConversationParticipant,
    Message,
    MessageType,
)
from app.modules.chat.schemas import (
    ConversationDetail,
    ConversationOut,
    MessageOut,
)
from app.modules.exchanges.models import ExchangeRequest
from app.modules.notifications import service as notifications
from app.modules.products.models import Product
from app.modules.products.service import product_brief
from app.modules.users.models import User
from app.modules.users.service import user_summary

CONVERSATION_OPTIONS = (
    joinedload(Conversation.exchange_request).joinedload(ExchangeRequest.requester),
    joinedload(Conversation.exchange_request).joinedload(ExchangeRequest.owner),
    joinedload(Conversation.exchange_request)
    .joinedload(ExchangeRequest.offered_product)
    .selectinload(Product.images),
    joinedload(Conversation.exchange_request)
    .joinedload(ExchangeRequest.requested_product)
    .selectinload(Product.images),
    joinedload(Conversation.exchange_request).joinedload(ExchangeRequest.exchange),
    selectinload(Conversation.participants).joinedload(ConversationParticipant.user),
)


def serialize_message(message: Message) -> MessageOut:
    return MessageOut(
        id=message.id,
        conversation_id=message.conversation_id,
        sender_id=message.sender_id,
        content=message.content,
        message_type=message.message_type,
        attachment_url=message.attachment_url,
        attachment_metadata=message.attachment_metadata,
        created_at=message.created_at,
        edited_at=message.edited_at,
        deleted_at=message.deleted_at,
    )


async def _get_conversation(
    db: AsyncSession, conversation_id: UUID, user_id: UUID
) -> Conversation:
    result = await db.execute(
        select(Conversation)
        .join(ConversationParticipant)
        .where(
            Conversation.id == conversation_id,
            ConversationParticipant.user_id == user_id,
        )
        .options(*CONVERSATION_OPTIONS)
    )
    conversation = result.unique().scalar_one_or_none()
    if conversation is None:
        raise NotFoundError("Conversation not found")
    return conversation


def _participant_for(conversation: Conversation, user_id: UUID) -> ConversationParticipant:
    for participant in conversation.participants:
        if participant.user_id == user_id:
            return participant
    raise NotFoundError("Conversation not found")


async def _last_message(db: AsyncSession, conversation_id: UUID) -> Message | None:
    return await db.scalar(
        select(Message)
        .where(Message.conversation_id == conversation_id, Message.deleted_at.is_(None))
        .order_by(Message.created_at.desc())
        .limit(1)
    )


async def _unread_for(
    db: AsyncSession, conversation_id: UUID, user_id: UUID, last_read_at: datetime | None
) -> int:
    conditions = [
        Message.conversation_id == conversation_id,
        Message.sender_id != user_id,
        Message.deleted_at.is_(None),
    ]
    if last_read_at is not None:
        conditions.append(Message.created_at > last_read_at)
    return int(
        await db.scalar(select(func.count()).select_from(Message).where(*conditions)) or 0
    )


async def _to_conversation_out(
    db: AsyncSession, conversation: Conversation, user_id: UUID
) -> ConversationOut:
    request = conversation.exchange_request
    participants = conversation.participants
    other = next((p for p in participants if p.user_id != user_id), participants[0])
    participant = _participant_for(conversation, user_id)
    last_message = await _last_message(db, conversation.id)
    unread = await _unread_for(
        db, conversation.id, user_id, participant.last_read_at
    )
    exchange = request.__dict__.get("exchange")
    return ConversationOut(
        id=conversation.id,
        exchange_request_id=conversation.exchange_request_id,
        request_status=request.status,
        exchange_status=exchange.status if exchange else None,
        other_user=user_summary(other.user),
        requested_product=product_brief(request.requested_product),
        offered_product=product_brief(request.offered_product),
        last_message=serialize_message(last_message) if last_message else None,
        unread_count=unread,
        other_user_online=(
            manager.is_user_online(other.user_id)
            or manager.is_online_in_conversation(conversation.id, other.user_id)
        ),
        other_last_read_at=other.last_read_at,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
    )


async def list_conversations(
    db: AsyncSession, user_id: UUID, page: int, page_size: int
) -> tuple[list[ConversationOut], int]:
    total = int(
        await db.scalar(
            select(func.count())
            .select_from(ConversationParticipant)
            .where(ConversationParticipant.user_id == user_id)
        )
        or 0
    )
    result = await db.execute(
        select(Conversation)
        .join(ConversationParticipant)
        .where(ConversationParticipant.user_id == user_id)
        .options(*CONVERSATION_OPTIONS)
        .order_by(
            Conversation.last_message_at.desc().nullslast(),
            Conversation.updated_at.desc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    conversations = result.unique().scalars().all()
    items = [await _to_conversation_out(db, conversation, user_id) for conversation in conversations]
    return items, total


async def get_conversation(
    db: AsyncSession, conversation_id: UUID, user_id: UUID
) -> ConversationDetail:
    conversation = await _get_conversation(db, conversation_id, user_id)
    base = await _to_conversation_out(db, conversation, user_id)
    return ConversationDetail(
        **base.model_dump(),
        participants=[user_summary(p.user) for p in conversation.participants],
    )


async def list_messages(
    db: AsyncSession,
    conversation_id: UUID,
    user_id: UUID,
    page: int,
    page_size: int,
) -> tuple[list[MessageOut], int]:
    await _get_conversation(db, conversation_id, user_id)
    total = int(
        await db.scalar(
            select(func.count())
            .select_from(Message)
            .where(
                Message.conversation_id == conversation_id,
                Message.deleted_at.is_(None),
            )
        )
        or 0
    )
    result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conversation_id, Message.deleted_at.is_(None))
        .order_by(Message.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    messages = list(result.scalars().all())
    messages.reverse()
    return [serialize_message(message) for message in messages], total


async def _assert_can_send(db: AsyncSession, conversation_id: UUID, user_id: UUID) -> None:
    allowed = await db.scalar(
        select(ConversationParticipant.id).where(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == user_id,
        )
    )
    if allowed is None:
        raise NotFoundError("Conversation not found")


async def send_message(
    db: AsyncSession,
    conversation_id: UUID,
    sender: User,
    content: str,
) -> MessageOut:
    cleaned = content.replace("\x00", "").strip()
    if not cleaned:
        raise AppError(400, "empty_message", "Message cannot be empty")
    if len(cleaned) > settings.max_message_length:
        raise AppError(
            400,
            "message_too_long",
            f"Messages are limited to {settings.max_message_length} characters",
        )
    if not await rate_limiter.allow(
        f"chat:{sender.id}", settings.chat_rate_limit_per_minute, 60
    ):
        raise AppError(429, "rate_limited", "You are sending messages too quickly")

    conversation = await _get_conversation(db, conversation_id, sender.id)
    message = Message(
        conversation_id=conversation_id,
        sender_id=sender.id,
        content=cleaned,
        message_type=MessageType.text,
        created_at=utcnow(),
    )
    db.add(message)
    conversation.last_message_at = message.created_at
    await db.flush()

    other_id = next(
        (p.user_id for p in conversation.participants if p.user_id != sender.id), None
    )
    if other_id:
        await notifications.notify_chat_message(
            db,
            user_id=other_id,
            conversation_id=conversation_id,
            sender_name=sender.full_name,
            content=cleaned,
        )
    payload = {
        "type": "message",
        "message": serialize_message(message).model_dump(mode="json"),
    }
    await manager.broadcast_conversation(conversation_id, payload)
    return serialize_message(message)


async def mark_read(
    db: AsyncSession, conversation_id: UUID, user_id: UUID
) -> tuple[datetime, int]:
    conversation = await _get_conversation(db, conversation_id, user_id)
    participant = _participant_for(conversation, user_id)
    now = utcnow()
    participant.last_read_at = now
    await db.flush()
    unread = await _unread_for(db, conversation_id, user_id, now)
    await manager.broadcast_conversation(
        conversation_id,
        {
            "type": "message_read",
            "conversation_id": str(conversation_id),
            "user_id": str(user_id),
            "last_read_at": now.isoformat(),
        },
        exclude_user_id=user_id,
    )
    return now, unread


async def unread_count(db: AsyncSession, user_id: UUID) -> int:
    return int(
        await db.scalar(
            select(func.count())
            .select_from(Message)
            .join(
                ConversationParticipant,
                ConversationParticipant.conversation_id == Message.conversation_id,
            )
            .where(
                ConversationParticipant.user_id == user_id,
                Message.sender_id != user_id,
                Message.deleted_at.is_(None),
                or_(
                    ConversationParticipant.last_read_at.is_(None),
                    Message.created_at > ConversationParticipant.last_read_at,
                ),
            )
        )
        or 0
    )


async def get_conversation_for_ws(
    db: AsyncSession, conversation_id: UUID, user_id: UUID
) -> Conversation | None:
    result = await db.execute(
        select(Conversation)
        .join(ConversationParticipant)
        .where(
            Conversation.id == conversation_id,
            ConversationParticipant.user_id == user_id,
        )
        .options(*CONVERSATION_OPTIONS)
    )
    return result.unique().scalar_one_or_none()
