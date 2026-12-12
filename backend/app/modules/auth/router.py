from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import rate_limiter
from app.common.exceptions import AppError
from app.modules.auth import service
from app.modules.auth.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageOnlyResponse,
    RefreshResponse,
    RegisterRequest,
    RegisterResponse,
    ResetPasswordRequest,
    TokenResponse,
    VerifyEmailRequest,
)
from app.modules.users import service as users_service

router = APIRouter(prefix="/auth", tags=["Authentication"])

COOKIE_PATH = "/api/v1/auth"


def _set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=token,
        max_age=settings.refresh_token_expire_days * 24 * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path=COOKIE_PATH,
        domain=settings.cookie_domain,
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        path=COOKIE_PATH,
        domain=settings.cookie_domain,
    )


def _client_meta(request: Request) -> tuple[str | None, str | None]:
    ip = request.client.host if request.client else None
    return request.headers.get("user-agent"), ip


async def _limit(request: Request, bucket: str, limit: int) -> None:
    if settings.environment == "test":
        return
    ip = request.client.host if request.client else "unknown"
    if not await rate_limiter.allow(f"{bucket}:{ip}", limit, 60):
        raise AppError(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "rate_limited",
            "Too many attempts. Please try again in a minute.",
        )


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> RegisterResponse:
    await _limit(request, "register", 10)
    user, verification_token = await service.register_user(db, payload)
    user_agent, ip = _client_meta(request)
    access_token, refresh_raw = await service.create_session(db, user, user_agent, ip)
    _set_refresh_cookie(response, refresh_raw)
    return RegisterResponse(
        access_token=access_token,
        expires_in=settings.access_token_expire_minutes * 60,
        user=await users_service.to_me(db, user),
        verification_token=verification_token,
    )


@router.post("/login", response_model=TokenResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    await _limit(request, "login", 10)
    user_agent, ip = _client_meta(request)
    user, access_token, refresh_raw = await service.authenticate_user(
        db, payload, user_agent, ip
    )
    _set_refresh_cookie(response, refresh_raw)
    return TokenResponse(
        access_token=access_token,
        expires_in=settings.access_token_expire_minutes * 60,
        user=await users_service.to_me(db, user),
    )


@router.post("/refresh", response_model=RefreshResponse)
async def refresh(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> RefreshResponse:
    raw = request.cookies.get(settings.refresh_cookie_name)
    if not raw:
        raise AppError(401, "unauthorized", "No refresh session found")
    user_agent, ip = _client_meta(request)
    user, access_token, new_raw = await service.rotate_refresh_token(
        db, raw, user_agent, ip
    )
    _set_refresh_cookie(response, new_raw)
    return RefreshResponse(
        access_token=access_token,
        expires_in=settings.access_token_expire_minutes * 60,
        user=await users_service.to_me(db, user),
    )


@router.post("/logout", response_model=MessageOnlyResponse)
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> MessageOnlyResponse:
    raw = request.cookies.get(settings.refresh_cookie_name)
    await service.revoke_refresh_token(db, raw)
    _clear_refresh_cookie(response)
    return MessageOnlyResponse(message="Signed out")


@router.post("/verify-email", response_model=MessageOnlyResponse)
async def verify_email(
    payload: VerifyEmailRequest, db: AsyncSession = Depends(get_db)
) -> MessageOnlyResponse:
    await service.verify_email(db, payload.token)
    return MessageOnlyResponse(message="Email verified successfully")


@router.post("/forgot-password", response_model=MessageOnlyResponse)
async def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> MessageOnlyResponse:
    await _limit(request, "forgot_password", 5)
    token = await service.request_password_reset(db, payload.email)
    return MessageOnlyResponse(
        message="If an account exists for that email, a reset link has been generated.",
        reset_token=token,
    )


@router.post("/reset-password", response_model=MessageOnlyResponse)
async def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> MessageOnlyResponse:
    await _limit(request, "reset_password", 10)
    await service.reset_password(db, payload.token, payload.password)
    _clear_refresh_cookie(response)
    return MessageOnlyResponse(message="Password updated. Please sign in again.")
