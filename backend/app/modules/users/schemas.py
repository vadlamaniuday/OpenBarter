from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.users.models import UserRole


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    avatar_url: str | None = None
    city: str
    locality: str


class PublicUser(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    avatar_url: str | None = None
    city: str
    locality: str
    bio: str | None = None
    created_at: datetime
    completed_exchanges: int = 0
    average_rating: float | None = None
    review_count: int = 0


class MeOut(PublicUser):
    email: str
    phone: str | None = None
    role: UserRole
    is_email_verified: bool


class UserUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=120)
    phone: str | None = Field(None, max_length=30)
    city: str | None = Field(None, min_length=2, max_length=100)
    locality: str | None = Field(None, min_length=1, max_length=120)
    bio: str | None = Field(None, max_length=1000)
    avatar_url: str | None = Field(None, max_length=1000)

    @field_validator("full_name", "city", "locality")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return value
        cleaned = value.strip()
        if cleaned and not all(ch.isdigit() or ch in "+- " for ch in cleaned):
            raise ValueError("Phone number contains invalid characters")
        return cleaned or None


class AvatarUploadResponse(BaseModel):
    avatar_url: str


class AdminUserOut(BaseModel):
    id: UUID
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    is_email_verified: bool
    city: str
    locality: str
    avatar_url: str | None = None
    created_at: datetime
    product_count: int = 0
    exchange_count: int = 0


class AdminUserUpdate(BaseModel):
    is_active: bool | None = None
    role: UserRole | None = None
