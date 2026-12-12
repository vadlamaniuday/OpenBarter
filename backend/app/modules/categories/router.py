from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import require_admin
from app.common.pagination import MessageResponse
from app.core.database import get_db
from app.modules.categories import service
from app.modules.categories.schemas import CategoryCreate, CategoryOut, CategoryUpdate
from app.modules.users.models import User

router = APIRouter(prefix="/categories", tags=["Categories"])
admin_router = APIRouter(prefix="/admin/categories", tags=["Admin · Categories"])


@router.get("", response_model=list[CategoryOut])
async def list_categories(db: AsyncSession = Depends(get_db)) -> list[CategoryOut]:
    return await service.list_categories(db)


@admin_router.get("", response_model=list[CategoryOut])
async def admin_list_categories(
    db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)
) -> list[CategoryOut]:
    return await service.list_categories(db, include_inactive=True)


@admin_router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
async def create_category(
    payload: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> CategoryOut:
    category = await service.create_category(db, payload)
    return CategoryOut.model_validate(category)


@admin_router.patch("/{category_id}", response_model=CategoryOut)
async def update_category(
    category_id: UUID,
    payload: CategoryUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> CategoryOut:
    category = await service.update_category(db, category_id, payload)
    return CategoryOut.model_validate(category)


@admin_router.delete("/{category_id}", response_model=MessageResponse)
async def delete_category(
    category_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> MessageResponse:
    await service.delete_category(db, category_id)
    return MessageResponse(message="Category deleted")
