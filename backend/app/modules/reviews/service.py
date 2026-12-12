from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.common.exceptions import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.modules.exchanges.models import Exchange, ExchangeStatus
from app.modules.notifications.models import NotificationType
from app.modules.notifications import service as notifications
from app.modules.reviews.models import Review
from app.modules.reviews.schemas import ReviewCreate, ReviewOut, RatingSummary
from app.modules.users.models import User
from app.modules.users.service import user_summary


async def create_review(
    db: AsyncSession, exchange_id: UUID, reviewer: User, payload: ReviewCreate
) -> ReviewOut:
    exchange = await db.scalar(
        select(Exchange).where(Exchange.id == exchange_id).with_for_update()
    )
    if exchange is None:
        raise NotFoundError("Exchange not found")
    if reviewer.id not in {exchange.owner_id, exchange.requester_id}:
        raise NotFoundError("Exchange not found")
    if exchange.status != ExchangeStatus.completed:
        raise BadRequestError("Reviews are available after the exchange is completed")
    existing = await db.scalar(
        select(Review.id).where(
            Review.exchange_id == exchange.id, Review.reviewer_id == reviewer.id
        )
    )
    if existing:
        raise ConflictError("You have already reviewed this exchange")
    reviewee_id = (
        exchange.requester_id if reviewer.id == exchange.owner_id else exchange.owner_id
    )
    if reviewee_id == reviewer.id:
        raise ForbiddenError("You cannot review yourself")
    review = Review(
        exchange_id=exchange.id,
        reviewer_id=reviewer.id,
        reviewee_id=reviewee_id,
        rating=payload.rating,
        comment=payload.comment,
    )
    db.add(review)
    await db.flush()
    await db.refresh(review, attribute_names=["reviewer"])
    await notifications.create_notification(
        db,
        user_id=reviewee_id,
        type=NotificationType.new_review,
        title=f"{reviewer.full_name} left you a review",
        body=f"{payload.rating}/5 stars" + (f" · “{payload.comment}”" if payload.comment else ""),
        link=f"/users/{reviewee_id}",
        data={"exchange_id": str(exchange.id)},
    )
    return ReviewOut(
        id=review.id,
        exchange_id=review.exchange_id,
        rating=review.rating,
        comment=review.comment,
        created_at=review.created_at,
        reviewer=user_summary(review.reviewer),
    )


async def list_reviews(
    db: AsyncSession, user_id: UUID, page: int, page_size: int
) -> tuple[list[ReviewOut], int]:
    total = int(
        await db.scalar(
            select(func.count()).select_from(Review).where(Review.reviewee_id == user_id)
        )
        or 0
    )
    result = await db.execute(
        select(Review)
        .where(Review.reviewee_id == user_id)
        .options(joinedload(Review.reviewer))
        .order_by(Review.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    items = [
        ReviewOut(
            id=review.id,
            exchange_id=review.exchange_id,
            rating=review.rating,
            comment=review.comment,
            created_at=review.created_at,
            reviewer=user_summary(review.reviewer),
        )
        for review in result.scalars().all()
    ]
    return items, total


async def rating_summary(db: AsyncSession, user_id: UUID) -> RatingSummary:
    rows = await db.execute(
        select(Review.rating, func.count(Review.id))
        .where(Review.reviewee_id == user_id)
        .group_by(Review.rating)
    )
    distribution = {str(score): 0 for score in range(1, 6)}
    total = 0
    weighted = 0
    for score, count in rows.all():
        distribution[str(score)] = int(count)
        total += int(count)
        weighted += int(score) * int(count)
    return RatingSummary(
        average_rating=round(weighted / total, 2) if total else None,
        review_count=total,
        distribution=distribution,
    )
