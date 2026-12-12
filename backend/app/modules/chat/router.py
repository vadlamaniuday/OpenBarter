from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import get_current_user
from app.common.pagination import Page, PaginationParams, build_page
from app.core.database import get_db
from app.modules.chat import service
from app.modules.chat.schemas import (
    ConversationDetail,
    ConversationOut,
    MessageCreate,
    MessageOut,
    ReadResponse,
    UnreadCountResponse,
)
from app.modules.users.models import User

router = APIRouter(prefix="/conversations", tags=["Chat"])


@router.get("", response_model=Page[ConversationOut])
async def list_conversations(
    pagination: PaginationParams = Depends(),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Page[ConversationOut]:
    items, total = await service.list_conversations(
        db, user.id, pagination.page, pagination.page_size
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@router.get("/unread-count", response_model=UnreadCountResponse)
async def get_unread_count(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UnreadCountResponse:
    return UnreadCountResponse(unread_count=await service.unread_count(db, user.id))


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(
    conversation_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ConversationDetail:
    return await service.get_conversation(db, conversation_id, user.id)


@router.get("/{conversation_id}/messages", response_model=Page[MessageOut])
async def list_messages(
    conversation_id: UUID,
    pagination: PaginationParams = Depends(),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Page[MessageOut]:
    items, total = await service.list_messages(
        db, conversation_id, user.id, pagination.page, pagination.page_size
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@router.post(
    "/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
)
async def send_message(
    conversation_id: UUID,
    payload: MessageCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MessageOut:
    return await service.send_message(db, conversation_id, user, payload.content)


@router.post("/{conversation_id}/read", response_model=ReadResponse)
async def mark_read(
    conversation_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ReadResponse:
    last_read_at, unread = await service.mark_read(db, conversation_id, user.id)
    return ReadResponse(last_read_at=last_read_at, unread_count=unread)
