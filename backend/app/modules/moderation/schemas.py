from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.modules.moderation.models import (
    ReportReason,
    ReportStatus,
    ReportTargetType,
)
from app.modules.products.schemas import ProductBrief
from app.modules.users.schemas import UserSummary


class ReportCreate(BaseModel):
    target_type: ReportTargetType
    target_id: UUID
    reason: ReportReason
    description: str | None = Field(None, max_length=2000)

    @field_validator("description")
    @classmethod
    def strip_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ReportOut(BaseModel):
    id: UUID
    target_type: ReportTargetType
    reason: ReportReason
    description: str | None = None
    status: ReportStatus
    reporter: UserSummary
    reported_user: UserSummary | None = None
    product: ProductBrief | None = None
    target_label: str
    admin_notes: str | None = None
    resolved_at: datetime | None = None
    created_at: datetime


class ReportUpdate(BaseModel):
    status: ReportStatus | None = None
    admin_notes: str | None = Field(None, max_length=2000)
    remove_listing: bool = False
    suspend_reported_user: bool = False


class AdminStats(BaseModel):
    users_total: int
    users_active: int
    listings_total: int
    listings_available: int
    pending_requests: int
    active_exchanges: int
    completed_exchanges: int
    open_reports: int
    messages_total: int


class AdminProductOut(BaseModel):
    id: UUID
    title: str
    status: str
    city: str
    locality: str
    created_at: datetime
    owner: UserSummary
    category_name: str
    report_count: int = 0


class AdminProductStatusUpdate(BaseModel):
    status: str
    reason: str | None = Field(None, max_length=1000)


class AdminExchangeUpdate(BaseModel):
    action: Literal["complete", "cancel", "reopen"]
    notes: str | None = Field(None, max_length=2000)
