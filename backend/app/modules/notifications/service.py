from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.exceptions import NotFoundError
from app.core.security import utcnow
from app.core.websocket_manager import manager
from app.modules.notifications.models import Notification, NotificationType
from app.modules.notifications.schemas import NotificationOut


def _serialize(notification: Notification) -> dict:
    return NotificationOut.model_validate(notification).model_dump(mode="json")


async def create_notification(
    db: AsyncSession,
    *,
    user_id: UUID,
    type: NotificationType,
    title: str,
    body: str | None = None,
    link: str | None = None,
    data: dict | None = None,
) -> Notification:
    notification = Notification(
        user_id=user_id,
        type=type,
        title=title,
        body=body,
        link=link,
        data=data,
        created_at=utcnow(),
    )
    db.add(notification)
    await db.flush()
    await manager.send_to_user(
        user_id, {"type": "notification", "notification": _serialize(notification)}
    )
    return notification


async def notify_chat_message(
    db: AsyncSession,
    *,
    user_id: UUID,
    conversation_id: UUID,
    sender_name: str,
    content: str,
) -> None:
    link = f"/chat/{conversation_id}"
    existing = await db.scalar(
        select(Notification).where(
            Notification.user_id == user_id,
            Notification.type == NotificationType.new_chat_message,
            Notification.is_read.is_(False),
            Notification.link == link,
        )
    )
    preview = content[:120] + ("…" if len(content) > 120 else "")
    if existing:
        existing.body = preview
        existing.created_at = utcnow()
        await db.flush()
        await manager.send_to_user(
            user_id, {"type": "notification", "notification": _serialize(existing)}
        )
        return
    await create_notification(
        db,
        user_id=user_id,
        type=NotificationType.new_chat_message,
        title=f"New message from {sender_name}",
        body=preview,
        link=link,
        data={"conversation_id": str(conversation_id)},
    )


async def list_notifications(
    db: AsyncSession,
    user_id: UUID,
    *,
    page: int,
    page_size: int,
    unread_only: bool = False,
) -> tuple[list[NotificationOut], int]:
    conditions = [Notification.user_id == user_id]
    if unread_only:
        conditions.append(Notification.is_read.is_(False))
    total = int(
        await db.scalar(select(func.count()).select_from(Notification).where(*conditions)) or 0
    )
    result = await db.execute(
        select(Notification)
        .where(*conditions)
        .order_by(Notification.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return [
        NotificationOut.model_validate(item) for item in result.scalars().all()
    ], total


async def unread_count(db: AsyncSession, user_id: UUID) -> int:
    return int(
        await db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user_id, Notification.is_read.is_(False))
        )
        or 0
    )


async def mark_read(db: AsyncSession, user_id: UUID, notification_id: UUID) -> Notification:
    notification = await db.get(Notification, notification_id)
    if notification is None or notification.user_id != user_id:
        raise NotFoundError("Notification not found")
    if not notification.is_read:
        notification.is_read = True
        notification.read_at = utcnow()
        await db.flush()
    return notification


async def mark_all_read(db: AsyncSession, user_id: UUID) -> int:
    result = await db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.is_read.is_(False))
        .values(is_read=True, read_at=utcnow())
    )
    await db.flush()
    return result.rowcount or 0


async def notification_counts(db: AsyncSession, user_id: UUID) -> dict[str, int]:
    total = int(
        await db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user_id)
        )
        or 0
    )
    unread = await unread_count(db, user_id)
    return {"total": total, "unread": unread}
