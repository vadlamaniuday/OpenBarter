from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import get_current_user
from app.common.pagination import Page, PaginationParams, build_page
from app.core.database import get_db
from app.modules.notifications import service
from app.modules.notifications.schemas import (
    MarkAllReadResponse,
    NotificationOut,
    UnreadCountResponse,
)
from app.modules.users.models import User

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=Page[NotificationOut])
async def list_notifications(
    pagination: PaginationParams = Depends(),
    unread_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Page[NotificationOut]:
    items, total = await service.list_notifications(
        db,
        user.id,
        page=pagination.page,
        page_size=pagination.page_size,
        unread_only=unread_only,
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@router.get("/unread-count", response_model=UnreadCountResponse)
async def get_unread_count(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UnreadCountResponse:
    return UnreadCountResponse(unread_count=await service.unread_count(db, user.id))


@router.patch("/{notification_id}/read", response_model=NotificationOut)
async def mark_read(
    notification_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> NotificationOut:
    from uuid import UUID

    notification = await service.mark_read(db, user.id, UUID(notification_id))
    return NotificationOut.model_validate(notification)


@router.post("/read-all", response_model=MarkAllReadResponse)
async def mark_all_read(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MarkAllReadResponse:
    marked = await service.mark_all_read(db, user.id)
    return MarkAllReadResponse(marked=marked, unread_count=await service.unread_count(db, user.id))
