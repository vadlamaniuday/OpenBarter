from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.exceptions import BadRequestError, NotFoundError
from app.core.storage import storage
from app.modules.exchanges.models import Exchange, ExchangeStatus
from app.modules.reviews.models import Review
from app.modules.users.models import User
from app.modules.users.schemas import MeOut, PublicUser, UserSummary, UserUpdate


async def get_user_stats(db: AsyncSession, user_id: UUID) -> dict[str, float | int | None]:
    completed = await db.scalar(
        select(func.count())
        .select_from(Exchange)
        .where(
            Exchange.status == ExchangeStatus.completed,
            (Exchange.owner_id == user_id) | (Exchange.requester_id == user_id),
        )
    )
    rating_row = (
        await db.execute(
            select(func.avg(Review.rating), func.count(Review.id)).where(
                Review.reviewee_id == user_id
            )
        )
    ).one()
    average = float(rating_row[0]) if rating_row[0] is not None else None
    return {
        "completed_exchanges": int(completed or 0),
        "average_rating": round(average, 2) if average is not None else None,
        "review_count": int(rating_row[1] or 0),
    }


def _public_fields(user: User) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "avatar_url": user.avatar_url,
        "city": user.city,
        "locality": user.locality,
        "bio": user.bio,
        "created_at": user.created_at,
    }


async def to_public_user(db: AsyncSession, user: User) -> PublicUser:
    stats = await get_user_stats(db, user.id)
    return PublicUser(**_public_fields(user), **stats)


async def to_me(db: AsyncSession, user: User) -> MeOut:
    stats = await get_user_stats(db, user.id)
    return MeOut(
        **_public_fields(user),
        **stats,
        email=user.email,
        phone=user.phone,
        role=user.role,
        is_email_verified=user.is_email_verified,
    )


async def get_user_or_404(db: AsyncSession, user_id: UUID) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return user


async def update_profile(db: AsyncSession, user: User, payload: UserUpdate) -> User:
    data = payload.model_dump(exclude_unset=True)
    if not data:
        raise BadRequestError("No profile changes were provided")
    for field, value in data.items():
        setattr(user, field, value)
    await db.flush()
    await db.refresh(user)
    return user


async def update_avatar(db: AsyncSession, user: User, data: bytes, content_type: str) -> User:
    stored = await storage.save("avatars", data, content_type)
    old_key = media_key_from_url(user.avatar_url)
    user.avatar_url = stored.url
    await db.flush()
    await db.refresh(user)
    if old_key:
        await storage.delete(old_key)
    return user


def media_key_from_url(url: str | None) -> str | None:
    from app.core.config import settings

    if not url:
        return None
    prefix = settings.media_url.rstrip("/") + "/"
    if url.startswith(prefix):
        return url[len(prefix) :]
    return None


def user_summary(user: User) -> UserSummary:
    return UserSummary(
        id=user.id,
        full_name=user.full_name,
        avatar_url=user.avatar_url,
        city=user.city,
        locality=user.locality,
    )
