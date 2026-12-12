from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import get_current_user, get_optional_user
from app.common.exceptions import NotFoundError
from app.common.pagination import Page, PaginationParams, MessageResponse, build_page
from app.core.config import settings
from app.core.database import get_db
from app.modules.products import service
from app.modules.products.models import ProductCondition, ProductImage, ProductStatus
from app.modules.products.schemas import (
    ProductCreate,
    ProductDetailResponse,
    ProductImageOut,
    ProductImageUploadResponse,
    ProductListItem,
    ProductOut,
    ProductUpdate,
)
from app.modules.users.models import User

router = APIRouter(prefix="/products", tags=["Products"])


@router.get("", response_model=Page[ProductListItem])
async def list_products(
    pagination: PaginationParams = Depends(),
    q: str | None = Query(None, max_length=120),
    category_id: UUID | None = None,
    condition: ProductCondition | None = None,
    city: str | None = Query(None, max_length=100),
    locality: str | None = Query(None, max_length=120),
    min_value: float | None = Query(None, ge=0),
    max_value: float | None = Query(None, ge=0),
    status_filter: ProductStatus | None = Query(None, alias="status"),
    sort: str = Query("newest", pattern="^(newest|oldest|value_asc|value_desc)$"),
    mine: bool = False,
    owner_id: UUID | None = None,
    db: AsyncSession = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
) -> Page[ProductListItem]:
    if mine:
        if viewer is None:
            from app.common.exceptions import UnauthorizedError

            raise UnauthorizedError()
        owner_id = viewer.id
    items, total = await service.list_products(
        db,
        page=pagination.page,
        page_size=pagination.page_size,
        q=q,
        category_id=category_id,
        condition=condition,
        city=city,
        locality=locality,
        min_value=min_value,
        max_value=max_value,
        status=status_filter,
        owner_id=owner_id,
        viewer=viewer,
        include_non_public=mine,
        sort=sort,
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProductOut:
    product = await service.create_product(db, user, payload)
    return service.product_out(product)


@router.get("/{product_id}", response_model=ProductDetailResponse)
async def get_product(
    product_id: UUID,
    db: AsyncSession = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
) -> ProductDetailResponse:
    product = await service.get_product_for_viewer(db, product_id, viewer)
    related = await service.related_products(db, product)
    return ProductDetailResponse(product=service.product_out(product), related=related)


@router.patch("/{product_id}", response_model=ProductOut)
async def update_product(
    product_id: UUID,
    payload: ProductUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProductOut:
    product = await service.get_product_or_404(db, product_id)
    updated = await service.update_product(db, product, user, payload)
    return service.product_out(updated)


@router.delete("/{product_id}", response_model=MessageResponse)
async def archive_product(
    product_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MessageResponse:
    product = await service.get_product_or_404(db, product_id)
    await service.archive_product(db, product, user)
    return MessageResponse(message="Listing archived")


@router.post(
    "/{product_id}/images",
    response_model=ProductImageUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_image(
    product_id: UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProductImageUploadResponse:
    product = await service.get_product_or_404(db, product_id)
    data = await file.read(settings.max_upload_size_mb * 1024 * 1024 + 1)
    image = await service.add_image(db, product, user, data, file.content_type or "")
    count = await db.scalar(
        select(func.count()).select_from(ProductImage).where(
            ProductImage.product_id == product.id
        )
    )
    return ProductImageUploadResponse(
        image=ProductImageOut.model_validate(image), image_count=int(count or 0)
    )


@router.delete("/{product_id}/images/{image_id}", response_model=MessageResponse)
async def delete_image(
    product_id: UUID,
    image_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MessageResponse:
    product = await service.get_product_or_404(db, product_id)
    if product.owner_id != user.id:
        from app.common.exceptions import ForbiddenError

        raise ForbiddenError("Only the owner can remove images")
    await service.delete_image(db, product, user, image_id)
    return MessageResponse(message="Image removed")
