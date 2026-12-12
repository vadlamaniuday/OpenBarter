from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.chat.models import MessageType
from app.modules.exchanges.models import ExchangeRequestStatus, ExchangeStatus
from app.modules.products.schemas import ProductBrief
from app.modules.users.schemas import UserSummary


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    conversation_id: UUID
    sender_id: UUID
    content: str
    message_type: MessageType
    attachment_url: str | None = None
    attachment_metadata: dict | None = None
    created_at: datetime
    edited_at: datetime | None = None
    deleted_at: datetime | None = None


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)

    @field_validator("content")
    @classmethod
    def strip_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty")
        return cleaned


class ConversationOut(BaseModel):
    id: UUID
    exchange_request_id: UUID
    request_status: ExchangeRequestStatus
    exchange_status: ExchangeStatus | None = None
    other_user: UserSummary
    requested_product: ProductBrief
    offered_product: ProductBrief
    last_message: MessageOut | None = None
    unread_count: int = 0
    other_user_online: bool = False
    other_last_read_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class ConversationDetail(ConversationOut):
    participants: list[UserSummary] = []


class UnreadCountResponse(BaseModel):
    unread_count: int


class ReadResponse(BaseModel):
    last_read_at: datetime
    unread_count: int = 0


class TypingEvent(BaseModel):
    type: str
    user_id: UUID | None = None
