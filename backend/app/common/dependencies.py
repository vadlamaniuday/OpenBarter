from uuid import UUID

from fastapi import Depends, WebSocket
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.common.exceptions import ForbiddenError, UnauthorizedError
from app.core.database import get_db
from app.core.security import decode_token
from app.modules.users.models import User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise UnauthorizedError()
    try:
        payload = decode_token(credentials.credentials)
    except Exception as exc:  # noqa: BLE001 - jwt raises several subclasses
        raise UnauthorizedError("Invalid or expired access token") from exc
    if payload.get("type") != "access":
        raise UnauthorizedError("Invalid token type")
    try:
        user_id = UUID(payload["sub"])
    except (KeyError, ValueError) as exc:
        raise UnauthorizedError("Invalid token subject") from exc
    user = await db.get(User, user_id)
    if user is None:
        raise UnauthorizedError("Account no longer exists")
    if not user.is_active:
        raise ForbiddenError("This account is suspended")
    return user


async def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    if credentials is None or not credentials.credentials:
        return None
    try:
        payload = decode_token(credentials.credentials)
        if payload.get("type") != "access":
            return None
        user = await db.get(User, UUID(payload["sub"]))
    except Exception:  # noqa: BLE001
        return None
    if user is None or not user.is_active:
        return None
    return user


async def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.admin:
        raise ForbiddenError("Administrator access required")
    return user


async def authenticate_websocket(websocket: WebSocket, db: AsyncSession) -> User | None:
    """Authenticate a WebSocket using the `token` query parameter."""
    token = websocket.query_params.get("token")
    if not token:
        return None
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            return None
        user = await db.get(User, UUID(payload["sub"]))
    except Exception:  # noqa: BLE001
        return None
    if user is None or not user.is_active:
        return None
    return user


async def get_user_with_profile(db: AsyncSession, user_id: UUID) -> User | None:
    result = await db.execute(
        select(User).where(User.id == user_id).options(selectinload(User.products))
    )
    return result.scalar_one_or_none()
