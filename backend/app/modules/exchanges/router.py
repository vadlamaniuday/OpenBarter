from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import get_current_user
from app.common.pagination import Page, PaginationParams, build_page
from app.core.database import get_db
from app.modules.exchanges import service
from app.modules.exchanges.models import ExchangeRequestStatus, ExchangeStatus
from app.modules.exchanges.schemas import (
    DisputeRequest,
    ExchangeCounts,
    ExchangeOut,
    ExchangeRequestCreate,
    ExchangeRequestOut,
)
from app.modules.reviews.models import Review
from app.modules.users.models import User

requests_router = APIRouter(prefix="/exchange-requests", tags=["Exchange requests"])
exchanges_router = APIRouter(prefix="/exchanges", tags=["Exchanges"])
dashboard_router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@requests_router.post("", response_model=ExchangeRequestOut, status_code=status.HTTP_201_CREATED)
async def create_request(
    payload: ExchangeRequestCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeRequestOut:
    request = await service.create_exchange_request(db, user, payload)
    return service.serialize_request(request)


@requests_router.get("/incoming", response_model=Page[ExchangeRequestOut])
async def incoming_requests(
    pagination: PaginationParams = Depends(),
    status_filter: ExchangeRequestStatus | None = Query(None, alias="status"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Page[ExchangeRequestOut]:
    items, total = await service.list_requests(
        db,
        user,
        direction="incoming",
        status_filter=status_filter,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@requests_router.get("/outgoing", response_model=Page[ExchangeRequestOut])
async def outgoing_requests(
    pagination: PaginationParams = Depends(),
    status_filter: ExchangeRequestStatus | None = Query(None, alias="status"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Page[ExchangeRequestOut]:
    items, total = await service.list_requests(
        db,
        user,
        direction="outgoing",
        status_filter=status_filter,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@requests_router.get("/{request_id}", response_model=ExchangeRequestOut)
async def get_request(
    request_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeRequestOut:
    request = await service.get_request_for_user(db, request_id, user)
    return service.serialize_request(request)


@requests_router.post("/{request_id}/accept", response_model=ExchangeOut)
async def accept_request(
    request_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeOut:
    exchange = await service.accept_request(db, request_id, user)
    return service.serialize_exchange(exchange)


@requests_router.post("/{request_id}/reject", response_model=ExchangeRequestOut)
async def reject_request(
    request_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeRequestOut:
    request = await service.reject_request(db, request_id, user)
    return service.serialize_request(request)


@requests_router.post("/{request_id}/withdraw", response_model=ExchangeRequestOut)
async def withdraw_request(
    request_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeRequestOut:
    request = await service.withdraw_request(db, request_id, user)
    return service.serialize_request(request)


@exchanges_router.get("", response_model=Page[ExchangeOut])
async def list_exchanges(
    pagination: PaginationParams = Depends(),
    status_filter: str = Query("all", alias="status", pattern="^(all|active|completed|cancelled|disputed)$"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Page[ExchangeOut]:
    statuses: list[ExchangeStatus] | None
    if status_filter == "active":
        statuses = [ExchangeStatus.in_progress, ExchangeStatus.disputed]
    elif status_filter == "completed":
        statuses = [ExchangeStatus.completed]
    elif status_filter == "cancelled":
        statuses = [ExchangeStatus.cancelled]
    elif status_filter == "disputed":
        statuses = [ExchangeStatus.disputed]
    else:
        statuses = None
    items, total = await service.list_exchanges(
        db,
        user,
        statuses=statuses,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@exchanges_router.get("/{exchange_id}", response_model=ExchangeOut)
async def get_exchange(
    exchange_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeOut:
    exchange = await service.get_exchange_for_user(db, exchange_id, user)
    reviewed = await db.scalar(
        select(Review.id).where(
            Review.exchange_id == exchange.id, Review.reviewer_id == user.id
        )
    )
    return service.serialize_exchange(exchange, reviewed is not None)


@exchanges_router.post("/{exchange_id}/confirm", response_model=ExchangeOut)
async def confirm_exchange(
    exchange_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeOut:
    exchange = await service.confirm_exchange(db, exchange_id, user)
    return service.serialize_exchange(exchange)


@exchanges_router.post("/{exchange_id}/cancel", response_model=ExchangeOut)
async def cancel_exchange(
    exchange_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeOut:
    exchange = await service.cancel_exchange(db, exchange_id, user)
    return service.serialize_exchange(exchange)


@exchanges_router.post("/{exchange_id}/dispute", response_model=ExchangeOut)
async def dispute_exchange(
    exchange_id: UUID,
    payload: DisputeRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeOut:
    exchange = await service.dispute_exchange(db, exchange_id, user, payload.reason)
    return service.serialize_exchange(exchange)


@dashboard_router.get("/summary", response_model=ExchangeCounts)
async def dashboard_summary(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ExchangeCounts:
    return await service.summary_counts(db, user)
