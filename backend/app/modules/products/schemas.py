from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.categories.schemas import CategoryOut
from app.modules.products.models import ProductCondition, ProductStatus
from app.modules.users.schemas import UserSummary


class ProductImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    url: str
    thumbnail_url: str | None = None
    position: int


class ProductCreate(BaseModel):
    title: str = Field(min_length=3, max_length=140)
    description: str = Field(min_length=10, max_length=5000)
    category_id: UUID
    condition: ProductCondition
    reference_value: Decimal | None = Field(None, ge=0, le=10_000_000)
    city: str = Field(min_length=2, max_length=100)
    locality: str = Field(min_length=1, max_length=120)
    looking_for: str = Field(min_length=3, max_length=2000)
    status: ProductStatus = ProductStatus.available

    @field_validator("title", "city", "locality", "looking_for", "description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("status")
    @classmethod
    def only_initial_statuses(cls, value: ProductStatus) -> ProductStatus:
        if value not in {ProductStatus.draft, ProductStatus.available}:
            raise ValueError("New listings can only be draft or available")
        return value


class ProductUpdate(BaseModel):
    title: str | None = Field(None, min_length=3, max_length=140)
    description: str | None = Field(None, min_length=10, max_length=5000)
    category_id: UUID | None = None
    condition: ProductCondition | None = None
    reference_value: Decimal | None = Field(None, ge=0, le=10_000_000)
    city: str | None = Field(None, min_length=2, max_length=100)
    locality: str | None = Field(None, min_length=1, max_length=120)
    looking_for: str | None = Field(None, min_length=3, max_length=2000)
    status: ProductStatus | None = None

    @field_validator("title", "city", "locality", "looking_for", "description")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value


class ProductListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: str
    condition: ProductCondition
    reference_value: Decimal | None
    city: str
    locality: str
    status: ProductStatus
    created_at: datetime
    owner: UserSummary
    category: CategoryOut
    thumbnail_url: str | None = None
    image_count: int = 0


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: str
    condition: ProductCondition
    reference_value: Decimal | None
    city: str
    locality: str
    looking_for: str
    status: ProductStatus
    views_count: int
    created_at: datetime
    updated_at: datetime
    owner: UserSummary
    category: CategoryOut
    images: list[ProductImageOut] = []


class ProductImageUploadResponse(BaseModel):
    image: ProductImageOut
    image_count: int


class ProductDetailResponse(BaseModel):
    product: ProductOut
    related: list[ProductListItem] = []


class ProductBrief(BaseModel):
    id: UUID
    title: str
    city: str
    locality: str
    status: ProductStatus
    reference_value: Decimal | None = None
    thumbnail_url: str | None = None


class ProductStatusUpdate(BaseModel):
    status: ProductStatus
