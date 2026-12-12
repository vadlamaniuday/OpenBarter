from datetime import timedelta
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.exceptions import BadRequestError, ConflictError, ForbiddenError, UnauthorizedError
from app.core.config import settings
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    needs_rehash,
    token_fingerprint,
    utcnow,
    verify_password,
)
from app.modules.auth.models import RefreshSession
from app.modules.auth.schemas import LoginRequest, RegisterRequest
from app.modules.users.models import User


def normalize_email(email: str) -> str:
    return email.strip().lower()


async def register_user(db: AsyncSession, payload: RegisterRequest) -> tuple[User, str | None]:
    email = normalize_email(payload.email)
    existing = await db.scalar(select(User.id).where(User.email == email))
    if existing:
        raise ConflictError("An account with this email already exists", "email_taken")

    verification_token = generate_opaque_token()
    user = User(
        email=email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        phone=payload.phone or None,
        city=payload.city,
        locality=payload.locality,
        email_verification_token_hash=token_fingerprint(verification_token),
        email_verification_expires_at=utcnow()
        + timedelta(hours=settings.email_token_expire_hours),
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError as exc:
        raise ConflictError("An account with this email already exists", "email_taken") from exc
    return user, verification_token if settings.debug else None


async def authenticate_user(
    db: AsyncSession, payload: LoginRequest, user_agent: str | None, ip: str | None
) -> tuple[User, str, str]:
    email = normalize_email(payload.email)
    user = await db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise UnauthorizedError("Invalid email or password")
    if not user.is_active:
        raise ForbiddenError("This account has been suspended")
    if needs_rehash(user.hashed_password):
        user.hashed_password = hash_password(payload.password)
    user.last_login_at = utcnow()
    access_token, refresh_raw = await create_session(db, user, user_agent, ip)
    await db.flush()
    return user, access_token, refresh_raw


async def create_session(
    db: AsyncSession, user: User, user_agent: str | None, ip: str | None
) -> tuple[str, str]:
    refresh_raw = generate_opaque_token()
    session = RefreshSession(
        user_id=user.id,
        token_hash=token_fingerprint(refresh_raw),
        expires_at=utcnow() + timedelta(days=settings.refresh_token_expire_days),
        user_agent=(user_agent or "")[:300] or None,
        ip_address=ip,
    )
    db.add(session)
    await db.flush()
    return create_access_token(str(user.id), user.role.value), refresh_raw


async def rotate_refresh_token(
    db: AsyncSession, refresh_raw: str, user_agent: str | None, ip: str | None
) -> tuple[User, str, str]:
    fingerprint = token_fingerprint(refresh_raw)
    session = await db.scalar(
        select(RefreshSession)
        .where(RefreshSession.token_hash == fingerprint)
        .with_for_update()
    )
    if session is None:
        raise UnauthorizedError("Invalid refresh token")
    if session.revoked_at is not None:
        # Token reuse: revoke every active session for the account.
        await db.execute(
            update(RefreshSession)
            .where(
                RefreshSession.user_id == session.user_id,
                RefreshSession.revoked_at.is_(None),
            )
            .values(revoked_at=utcnow())
        )
        raise UnauthorizedError("Refresh token has already been used")
    if session.expires_at <= utcnow():
        raise UnauthorizedError("Refresh token has expired")

    user = await db.get(User, session.user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("Account is not available")

    access_token, new_raw = await create_session(db, user, user_agent, ip)
    new_session = await db.scalar(
        select(RefreshSession).where(
            RefreshSession.token_hash == token_fingerprint(new_raw)
        )
    )
    session.revoked_at = utcnow()
    if new_session is not None:
        session.replaced_by_session_id = new_session.id
    await db.flush()
    return user, access_token, new_raw


async def revoke_refresh_token(db: AsyncSession, refresh_raw: str | None) -> None:
    if not refresh_raw:
        return
    session = await db.scalar(
        select(RefreshSession).where(
            RefreshSession.token_hash == token_fingerprint(refresh_raw)
        )
    )
    if session and session.revoked_at is None:
        session.revoked_at = utcnow()
        await db.flush()


async def revoke_all_sessions(db: AsyncSession, user_id: UUID) -> None:
    await db.execute(
        update(RefreshSession)
        .where(RefreshSession.user_id == user_id, RefreshSession.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


async def verify_email(db: AsyncSession, raw_token: str) -> User:
    user = await db.scalar(
        select(User).where(
            User.email_verification_token_hash == token_fingerprint(raw_token)
        )
    )
    if user is None:
        raise BadRequestError("This verification link is invalid")
    if user.email_verification_expires_at and user.email_verification_expires_at <= utcnow():
        raise BadRequestError("This verification link has expired")
    user.is_email_verified = True
    user.email_verification_token_hash = None
    user.email_verification_expires_at = None
    await db.flush()
    return user


async def request_password_reset(db: AsyncSession, email: str) -> str | None:
    user = await db.scalar(select(User).where(User.email == normalize_email(email)))
    if user is None or not user.is_active:
        return None
    raw_token = generate_opaque_token()
    user.password_reset_token_hash = token_fingerprint(raw_token)
    user.password_reset_expires_at = utcnow() + timedelta(
        hours=settings.password_reset_expire_hours
    )
    await db.flush()
    return raw_token if settings.debug else None


async def reset_password(db: AsyncSession, raw_token: str, new_password: str) -> None:
    user = await db.scalar(
        select(User).where(User.password_reset_token_hash == token_fingerprint(raw_token))
    )
    if user is None:
        raise BadRequestError("This password reset link is invalid")
    if user.password_reset_expires_at and user.password_reset_expires_at <= utcnow():
        raise BadRequestError("This password reset link has expired")
    user.hashed_password = hash_password(new_password)
    user.password_reset_token_hash = None
    user.password_reset_expires_at = None
    await revoke_all_sessions(db, user.id)
    await db.flush()
