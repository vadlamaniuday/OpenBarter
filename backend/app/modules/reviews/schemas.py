from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.users.schemas import UserSummary


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(None, max_length=2000)

    @field_validator("comment")
    @classmethod
    def strip_comment(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    exchange_id: UUID
    rating: int
    comment: str | None
    created_at: datetime
    reviewer: UserSummary


class RatingSummary(BaseModel):
    average_rating: float | None
    review_count: int
    distribution: dict[str, int] = {}
