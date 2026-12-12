from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import get_current_user
from app.common.pagination import Page, PaginationParams, build_page
from app.core.database import get_db
from app.modules.reviews import service
from app.modules.reviews.schemas import RatingSummary, ReviewCreate, ReviewOut
from app.modules.users.models import User

router = APIRouter(tags=["Reviews"])


@router.post(
    "/exchanges/{exchange_id}/reviews",
    response_model=ReviewOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_review(
    exchange_id: UUID,
    payload: ReviewCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ReviewOut:
    return await service.create_review(db, exchange_id, user, payload)


@router.get("/users/{user_id}/reviews", response_model=Page[ReviewOut])
async def list_reviews(
    user_id: UUID,
    pagination: PaginationParams = Depends(),
    db: AsyncSession = Depends(get_db),
) -> Page[ReviewOut]:
    items, total = await service.list_reviews(
        db, user_id, pagination.page, pagination.page_size
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@router.get("/users/{user_id}/reviews/summary", response_model=RatingSummary)
async def review_summary(
    user_id: UUID, db: AsyncSession = Depends(get_db)
) -> RatingSummary:
    return await service.rating_summary(db, user_id)
