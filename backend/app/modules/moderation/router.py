from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import get_current_user, require_admin
from app.common.pagination import Page, PaginationParams, MessageResponse, build_page
from app.core.database import get_db
from app.modules.exchanges.models import ExchangeStatus
from app.modules.exchanges.schemas import ExchangeOut
from app.modules.moderation import service
from app.modules.moderation.models import ReportStatus
from app.modules.moderation.schemas import (
    AdminExchangeUpdate,
    AdminProductOut,
    AdminProductStatusUpdate,
    AdminStats,
    ReportCreate,
    ReportOut,
    ReportUpdate,
)
from app.modules.products.models import ProductStatus
from app.modules.users.models import User
from app.modules.users.schemas import AdminUserOut, AdminUserUpdate

router = APIRouter(tags=["Reports"])
admin_router = APIRouter(prefix="/admin", tags=["Admin"])


@router.post("/reports", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
async def create_report(
    payload: ReportCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ReportOut:
    return await service.create_report(db, user, payload)


@admin_router.get("/reports", response_model=Page[ReportOut])
async def list_reports(
    pagination: PaginationParams = Depends(),
    status_filter: ReportStatus | None = Query(None, alias="status"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> Page[ReportOut]:
    items, total = await service.list_reports(
        db,
        status_filter=status_filter,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@admin_router.patch("/reports/{report_id}", response_model=ReportOut)
async def update_report(
    report_id: UUID,
    payload: ReportUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> ReportOut:
    return await service.update_report(db, report_id, admin, payload)


@admin_router.get("/stats", response_model=AdminStats)
async def get_stats(
    db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)
) -> AdminStats:
    return await service.admin_stats(db)


@admin_router.get("/users", response_model=Page[AdminUserOut])
async def list_users(
    pagination: PaginationParams = Depends(),
    q: str | None = Query(None, max_length=120),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> Page[AdminUserOut]:
    items, total = await service.list_admin_users(
        db, q=q, page=pagination.page, page_size=pagination.page_size
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@admin_router.patch("/users/{user_id}", response_model=AdminUserOut)
async def update_user(
    user_id: UUID,
    payload: AdminUserUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> AdminUserOut:
    return await service.admin_update_user(db, user_id, admin, payload)


@admin_router.get("/products", response_model=Page[AdminProductOut])
async def list_products(
    pagination: PaginationParams = Depends(),
    q: str | None = Query(None, max_length=120),
    status_filter: ProductStatus | None = Query(None, alias="status"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> Page[AdminProductOut]:
    items, total = await service.list_admin_products(
        db,
        q=q,
        status_filter=status_filter,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@admin_router.patch("/products/{product_id}", response_model=MessageResponse)
async def update_product_status(
    product_id: UUID,
    payload: AdminProductStatusUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> MessageResponse:
    try:
        new_status = ProductStatus(payload.status)
    except ValueError as exc:
        raise service.BadRequestError("Unsupported product status") from exc
    await service.admin_set_product_status(db, product_id, admin, new_status, payload.reason)
    return MessageResponse(message="Listing updated")


@admin_router.get("/exchanges", response_model=Page[ExchangeOut])
async def list_exchanges(
    pagination: PaginationParams = Depends(),
    status_filter: ExchangeStatus | None = Query(None, alias="status"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> Page[ExchangeOut]:
    items, total = await service.list_admin_exchanges(
        db,
        status_filter=status_filter,
        page=pagination.page,
        page_size=pagination.page_size,
    )
    return build_page(items, total, pagination.page, pagination.page_size)


@admin_router.patch("/exchanges/{exchange_id}", response_model=ExchangeOut)
async def resolve_exchange(
    exchange_id: UUID,
    payload: AdminExchangeUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> ExchangeOut:
    return await service.admin_resolve_exchange(
        db, exchange_id, admin, payload.action, payload.notes
    )
