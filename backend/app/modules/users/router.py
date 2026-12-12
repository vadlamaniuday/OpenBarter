from uuid import UUID

from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import get_current_user, get_optional_user
from app.common.pagination import Page, PaginationParams, build_page
from app.core.config import settings
from app.core.database import get_db
from app.modules.products import service as products_service
from app.modules.products.schemas import ProductListItem
from app.modules.users import service
from app.modules.users.models import User
from app.modules.users.schemas import (
    AvatarUploadResponse,
    MeOut,
    PublicUser,
    UserUpdate,
)

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=MeOut)
async def get_me(
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)
) -> MeOut:
    return await service.to_me(db, user)


@router.patch("/me", response_model=MeOut)
async def update_me(
    payload: UserUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MeOut:
    updated = await service.update_profile(db, user, payload)
    return await service.to_me(db, updated)


@router.post("/me/avatar", response_model=AvatarUploadResponse)
async def upload_avatar(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AvatarUploadResponse:
    data = await file.read(settings.max_upload_size_mb * 1024 * 1024 + 1)
    updated = await service.update_avatar(db, user, data, file.content_type or "")
    await service.to_me(db, updated)
    return AvatarUploadResponse(avatar_url=updated.avatar_url or "")


@router.get("/{user_id}", response_model=PublicUser)
async def get_user(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
) -> PublicUser:
    user = await service.get_user_or_404(db, user_id)
    if not user.is_active and (viewer is None or viewer.id != user.id):
        from app.common.exceptions import NotFoundError

        raise NotFoundError("User not found")
    return await service.to_public_user(db, user)


@router.get("/{user_id}/products", response_model=Page[ProductListItem])
async def get_user_products(
    user_id: UUID,
    pagination: PaginationParams = Depends(),
    db: AsyncSession = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
) -> Page[ProductListItem]:
    await service.get_user_or_404(db, user_id)
    is_self = viewer is not None and viewer.id == user_id
    items, total = await products_service.list_products(
        db,
        page=pagination.page,
        page_size=pagination.page_size,
        owner_id=user_id,
        viewer=viewer,
        include_non_public=is_self,
        status=None,
    )
    return build_page(items, total, pagination.page, pagination.page_size)
