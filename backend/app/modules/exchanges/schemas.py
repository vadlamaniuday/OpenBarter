from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.exchanges.models import ExchangeRequestStatus, ExchangeStatus
from app.modules.products.schemas import ProductBrief
from app.modules.users.schemas import UserSummary


class ExchangeRequestCreate(BaseModel):
    requested_product_id: UUID
    offered_product_id: UUID
    message: str | None = Field(None, max_length=1000)

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ExchangeRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    status: ExchangeRequestStatus
    message: str | None
    requester: UserSummary
    owner: UserSummary
    offered_product: ProductBrief
    requested_product: ProductBrief
    conversation_id: UUID | None = None
    exchange_id: UUID | None = None
    created_at: datetime
    responded_at: datetime | None = None
    expires_at: datetime | None = None


class ExchangeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    exchange_request_id: UUID
    status: ExchangeStatus
    owner: UserSummary
    requester: UserSummary
    product_a: ProductBrief
    product_b: ProductBrief
    conversation_id: UUID | None = None
    owner_confirmed_at: datetime | None = None
    requester_confirmed_at: datetime | None = None
    completed_at: datetime | None = None
    cancelled_at: datetime | None = None
    dispute_reason: str | None = None
    created_at: datetime
    my_review_submitted: bool = False


class DisputeRequest(BaseModel):
    reason: str = Field(min_length=5, max_length=2000)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: str) -> str:
        return value.strip()


class ExchangeCounts(BaseModel):
    incoming_pending: int
    outgoing_pending: int
    active: int
    completed: int
    unread_messages: int
    active_listings: int
