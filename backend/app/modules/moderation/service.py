from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.common.exceptions import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
)
from app.core.security import utcnow
from app.modules.auth import service as auth_service
from app.modules.chat.models import ConversationParticipant, Message
from app.modules.exchanges.models import (
    Exchange,
    ExchangeRequest,
    ExchangeRequestStatus,
    ExchangeStatus,
)
from app.modules.exchanges.service import (
    EXCHANGE_OPTIONS,
    serialize_exchange,
)
from app.modules.moderation.models import (
    AuditLog,
    Report,
    ReportStatus,
    ReportTargetType,
)
from app.modules.moderation.schemas import (
    AdminProductOut,
    AdminStats,
    ReportCreate,
    ReportOut,
    ReportUpdate,
)
from app.modules.notifications import service as notifications
from app.modules.notifications.models import NotificationType
from app.modules.products.models import Product, ProductStatus
from app.modules.products.service import product_brief
from app.modules.users.models import User, UserRole
from app.modules.users.schemas import AdminUserOut, AdminUserUpdate
from app.modules.users.service import user_summary

REPORT_OPTIONS = (
    joinedload(Report.reporter),
    joinedload(Report.reported_user),
    joinedload(Report.product).selectinload(Product.images),
)


def _target_label(report: Report) -> str:
    if report.product is not None:
        return report.product.title
    if report.message_id is not None:
        return "Chat message"
    if report.exchange_id is not None:
        return "Exchange"
    if report.reported_user is not None:
        return report.reported_user.full_name
    return "Reported item"


def _serialize_report(report: Report) -> ReportOut:
    return ReportOut(
        id=report.id,
        target_type=report.target_type,
        reason=report.reason,
        description=report.description,
        status=report.status,
        reporter=user_summary(report.reporter),
        reported_user=user_summary(report.reported_user) if report.reported_user else None,
        product=product_brief(report.product) if report.product else None,
        target_label=_target_label(report),
        admin_notes=report.admin_notes,
        resolved_at=report.resolved_at,
        created_at=report.created_at,
    )


async def _load_report(db: AsyncSession, report_id: UUID) -> Report:
    result = await db.execute(
        select(Report).where(Report.id == report_id).options(*REPORT_OPTIONS)
    )
    report = result.unique().scalar_one_or_none()
    if report is None:
        raise NotFoundError("Report not found")
    return report


async def audit(
    db: AsyncSession,
    admin: User,
    action: str,
    entity_type: str,
    entity_id: str | None = None,
    details: dict | None = None,
) -> None:
    db.add(
        AuditLog(
            admin_id=admin.id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details,
            created_at=utcnow(),
        )
    )
    await db.flush()


async def create_report(db: AsyncSession, reporter: User, payload: ReportCreate) -> ReportOut:
    report = Report(
        reporter_id=reporter.id,
        target_type=payload.target_type,
        reason=payload.reason,
        description=payload.description,
        status=ReportStatus.open,
    )
    duplicate_conditions = [
        Report.reporter_id == reporter.id,
        Report.target_type == payload.target_type,
        Report.status.in_([ReportStatus.open, ReportStatus.under_review]),
    ]

    if payload.target_type == ReportTargetType.product:
        product = await db.get(Product, payload.target_id)
        if product is None or product.status == ProductStatus.removed:
            raise NotFoundError("Listing not found")
        if product.owner_id == reporter.id:
            raise BadRequestError("You cannot report your own listing")
        report.product_id = product.id
        report.reported_user_id = product.owner_id
        duplicate_conditions.append(Report.product_id == product.id)
    elif payload.target_type == ReportTargetType.user:
        target = await db.get(User, payload.target_id)
        if target is None:
            raise NotFoundError("User not found")
        if target.id == reporter.id:
            raise BadRequestError("You cannot report yourself")
        report.reported_user_id = target.id
        duplicate_conditions.append(Report.reported_user_id == target.id)
    elif payload.target_type == ReportTargetType.message:
        message = await db.get(Message, payload.target_id)
        if message is None:
            raise NotFoundError("Message not found")
        if message.sender_id == reporter.id:
            raise BadRequestError("You cannot report your own message")
        membership = await db.scalar(
            select(ConversationParticipant.id).where(
                ConversationParticipant.conversation_id == message.conversation_id,
                ConversationParticipant.user_id == reporter.id,
            )
        )
        if membership is None:
            raise NotFoundError("Message not found")
        report.message_id = message.id
        report.conversation_id = message.conversation_id
        report.reported_user_id = message.sender_id
        duplicate_conditions.append(Report.message_id == message.id)
    else:
        exchange = await db.get(Exchange, payload.target_id)
        if exchange is None:
            raise NotFoundError("Exchange not found")
        if reporter.id not in {exchange.owner_id, exchange.requester_id}:
            raise NotFoundError("Exchange not found")
        report.exchange_id = exchange.id
        report.reported_user_id = (
            exchange.requester_id
            if reporter.id == exchange.owner_id
            else exchange.owner_id
        )
        duplicate_conditions.append(Report.exchange_id == exchange.id)

    existing = await db.scalar(select(Report.id).where(*duplicate_conditions))
    if existing:
        raise ConflictError("You have already reported this item")

    db.add(report)
    await db.flush()

    admins = await db.execute(
        select(User.id).where(User.role == UserRole.admin, User.is_active.is_(True))
    )
    for admin_id in admins.scalars().all():
        await notifications.create_notification(
            db,
            user_id=admin_id,
            type=NotificationType.listing_reported,
            title="New moderation report",
            body=f"{reporter.full_name} reported {payload.target_type.value}: {payload.reason.value.replace('_', ' ')}",
            link="/admin",
            data={"report_id": str(report.id)},
        )
    return _serialize_report(await _load_report(db, report.id))


async def list_reports(
    db: AsyncSession,
    *,
    status_filter: ReportStatus | None,
    page: int,
    page_size: int,
) -> tuple[list[ReportOut], int]:
    conditions = []
    if status_filter:
        conditions.append(Report.status == status_filter)
    total = int(
        await db.scalar(select(func.count()).select_from(Report).where(*conditions)) or 0
    )
    result = await db.execute(
        select(Report)
        .where(*conditions)
        .options(*REPORT_OPTIONS)
        .order_by(Report.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    reports = result.unique().scalars().all()
    return [_serialize_report(report) for report in reports], total


async def update_report(
    db: AsyncSession, report_id: UUID, admin: User, payload: ReportUpdate
) -> ReportOut:
    report = await _load_report(db, report_id)
    if payload.status is not None:
        report.status = payload.status
        if payload.status in {ReportStatus.resolved, ReportStatus.dismissed}:
            report.resolved_at = utcnow()
            report.resolved_by_id = admin.id
        else:
            report.resolved_at = None
            report.resolved_by_id = None
    if payload.admin_notes is not None:
        report.admin_notes = payload.admin_notes

    if payload.remove_listing and report.product_id:
        product = await db.get(Product, report.product_id)
        if product is not None and product.status != ProductStatus.removed:
            if product.status == ProductStatus.reserved:
                raise BadRequestError(
                    "This listing is reserved in an active exchange; resolve the exchange first"
                )
            product.status = ProductStatus.removed
            await notifications.create_notification(
                db,
                user_id=product.owner_id,
                type=NotificationType.listing_removed,
                title="Your listing was removed",
                body=f"“{product.title}” was removed after a moderation review.",
                link="/dashboard/listings",
                data={"product_id": str(product.id)},
            )

    if payload.suspend_reported_user and report.reported_user_id:
        if report.reported_user_id == admin.id:
            raise ForbiddenError("You cannot suspend your own account")
        target = await db.get(User, report.reported_user_id)
        if target is not None and target.is_active:
            target.is_active = False
            await auth_service.revoke_all_sessions(db, target.id)
            await notifications.create_notification(
                db,
                user_id=target.id,
                type=NotificationType.account_suspended,
                title="Your account has been suspended",
                body="Contact OpenBarter support if you believe this is a mistake.",
                link="/",
            )

    await audit(
        db,
        admin,
        "report.update",
        "report",
        str(report.id),
        {
            "status": report.status.value,
            "remove_listing": payload.remove_listing,
            "suspend_user": payload.suspend_reported_user,
        },
    )
    await db.flush()
    return _serialize_report(await _load_report(db, report.id))


async def admin_stats(db: AsyncSession) -> AdminStats:
    async def count(model, *conditions) -> int:
        return int(
            await db.scalar(select(func.count()).select_from(model).where(*conditions)) or 0
        )

    return AdminStats(
        users_total=await count(User),
        users_active=await count(User, User.is_active.is_(True)),
        listings_total=await count(Product),
        listings_available=await count(Product, Product.status == ProductStatus.available),
        pending_requests=await count(
            ExchangeRequest, ExchangeRequest.status == ExchangeRequestStatus.pending
        ),
        active_exchanges=await count(
            Exchange, Exchange.status == ExchangeStatus.in_progress
        ),
        completed_exchanges=await count(
            Exchange, Exchange.status == ExchangeStatus.completed
        ),
        open_reports=await count(
            Report, Report.status.in_([ReportStatus.open, ReportStatus.under_review])
        ),
        messages_total=await count(Message),
    )


async def list_admin_users(
    db: AsyncSession,
    *,
    q: str | None,
    page: int,
    page_size: int,
) -> tuple[list[AdminUserOut], int]:
    conditions = []
    if q:
        pattern = f"%{q.strip()}%"
        conditions.append(or_(User.email.ilike(pattern), User.full_name.ilike(pattern)))
    total = int(
        await db.scalar(select(func.count()).select_from(User).where(*conditions)) or 0
    )
    result = await db.execute(
        select(User)
        .where(*conditions)
        .order_by(User.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    users = result.scalars().all()
    user_ids = [user.id for user in users]

    product_counts: dict[UUID, int] = {}
    exchange_counts: dict[UUID, int] = {}
    if user_ids:
        rows = await db.execute(
            select(Product.owner_id, func.count(Product.id))
            .where(Product.owner_id.in_(user_ids))
            .group_by(Product.owner_id)
        )
        product_counts = {row[0]: int(row[1]) for row in rows.all()}
        rows = await db.execute(
            select(Exchange.owner_id, func.count(Exchange.id))
            .where(Exchange.owner_id.in_(user_ids))
            .group_by(Exchange.owner_id)
        )
        exchange_counts = {row[0]: int(row[1]) for row in rows.all()}

    items = [
        AdminUserOut(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            is_active=user.is_active,
            is_email_verified=user.is_email_verified,
            city=user.city,
            locality=user.locality,
            avatar_url=user.avatar_url,
            created_at=user.created_at,
            product_count=product_counts.get(user.id, 0),
            exchange_count=exchange_counts.get(user.id, 0),
        )
        for user in users
    ]
    return items, total


async def admin_update_user(
    db: AsyncSession, user_id: UUID, admin: User, payload: AdminUserUpdate
) -> AdminUserOut:
    target = await db.get(User, user_id)
    if target is None:
        raise NotFoundError("User not found")
    if target.id == admin.id and payload.is_active is False:
        raise ForbiddenError("You cannot suspend your own account")
    if payload.is_active is not None and payload.is_active != target.is_active:
        target.is_active = payload.is_active
        if not payload.is_active:
            await auth_service.revoke_all_sessions(db, target.id)
    if payload.role is not None:
        target.role = payload.role
    await audit(
        db,
        admin,
        "user.update",
        "user",
        str(target.id),
        {"is_active": target.is_active, "role": target.role.value},
    )
    await db.flush()
    return AdminUserOut(
        id=target.id,
        email=target.email,
        full_name=target.full_name,
        role=target.role,
        is_active=target.is_active,
        is_email_verified=target.is_email_verified,
        city=target.city,
        locality=target.locality,
        avatar_url=target.avatar_url,
        created_at=target.created_at,
    )


async def list_admin_products(
    db: AsyncSession,
    *,
    q: str | None,
    status_filter: ProductStatus | None,
    page: int,
    page_size: int,
) -> tuple[list[AdminProductOut], int]:
    conditions = []
    if q:
        conditions.append(Product.title.ilike(f"%{q.strip()}%"))
    if status_filter:
        conditions.append(Product.status == status_filter)
    total = int(
        await db.scalar(select(func.count()).select_from(Product).where(*conditions)) or 0
    )
    result = await db.execute(
        select(Product)
        .where(*conditions)
        .options(joinedload(Product.owner), joinedload(Product.category))
        .order_by(Product.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    products = result.unique().scalars().all()
    ids = [product.id for product in products]
    counts: dict[UUID, int] = {}
    if ids:
        rows = await db.execute(
            select(Report.product_id, func.count(Report.id))
            .where(
                Report.product_id.in_(ids),
                Report.status.in_([ReportStatus.open, ReportStatus.under_review]),
            )
            .group_by(Report.product_id)
        )
        counts = {row[0]: int(row[1]) for row in rows.all()}
    items = [
        AdminProductOut(
            id=product.id,
            title=product.title,
            status=product.status.value,
            city=product.city,
            locality=product.locality,
            created_at=product.created_at,
            owner=user_summary(product.owner),
            category_name=product.category.name,
            report_count=counts.get(product.id, 0),
        )
        for product in products
    ]
    return items, total


async def admin_set_product_status(
    db: AsyncSession,
    product_id: UUID,
    admin: User,
    new_status: ProductStatus,
    reason: str | None,
) -> Product:
    product = await db.get(Product, product_id)
    if product is None:
        raise NotFoundError("Listing not found")
    if new_status not in {ProductStatus.removed, ProductStatus.available, ProductStatus.archived}:
        raise BadRequestError("Unsupported administrative status change")
    if product.status == ProductStatus.exchanged and new_status != ProductStatus.removed:
        raise BadRequestError("Exchanged listings cannot be returned to circulation")
    if product.status == ProductStatus.reserved and new_status == ProductStatus.removed:
        raise BadRequestError("Resolve the active exchange before removing this listing")
    product.status = new_status
    await audit(
        db,
        admin,
        "product.status",
        "product",
        str(product.id),
        {"status": new_status.value, "reason": reason},
    )
    if new_status == ProductStatus.removed:
        await notifications.create_notification(
            db,
            user_id=product.owner_id,
            type=NotificationType.listing_removed,
            title="Your listing was removed",
            body=f"“{product.title}” was removed by moderation.",
            link="/dashboard/listings",
            data={"product_id": str(product.id)},
        )
    await db.flush()
    return product


async def list_admin_exchanges(
    db: AsyncSession,
    *,
    status_filter: ExchangeStatus | None,
    page: int,
    page_size: int,
) -> tuple[list, int]:
    conditions = []
    if status_filter:
        conditions.append(Exchange.status == status_filter)
    total = int(
        await db.scalar(select(func.count()).select_from(Exchange).where(*conditions)) or 0
    )
    result = await db.execute(
        select(Exchange)
        .where(*conditions)
        .options(*EXCHANGE_OPTIONS)
        .order_by(Exchange.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return [
        serialize_exchange(exchange, False)
        for exchange in result.unique().scalars().all()
    ], total


async def admin_resolve_exchange(
    db: AsyncSession,
    exchange_id: UUID,
    admin: User,
    action: str,
    notes: str | None,
):
    """Complete, cancel or reopen an exchange after moderation review."""
    exchange = await db.scalar(
        select(Exchange).where(Exchange.id == exchange_id).with_for_update()
    )
    if exchange is None:
        raise NotFoundError("Exchange not found")
    if exchange.status == ExchangeStatus.completed:
        raise BadRequestError("Completed exchanges are final and cannot be reopened")
    if exchange.status in {ExchangeStatus.completed, ExchangeStatus.cancelled} and action != "reopen":
        raise BadRequestError("This exchange is already closed")

    product_ids = sorted([exchange.product_a_id, exchange.product_b_id])
    products = await db.execute(
        select(Product)
        .where(Product.id.in_(product_ids))
        .order_by(Product.id)
        .with_for_update()
    )
    product_rows = products.scalars().all()
    request = await db.get(ExchangeRequest, exchange.exchange_request_id)
    now = utcnow()

    if action == "complete":
        for product in product_rows:
            product.status = ProductStatus.exchanged
        exchange.status = ExchangeStatus.completed
        exchange.completed_at = now
        exchange.cancelled_at = None
        exchange.owner_confirmed_at = exchange.owner_confirmed_at or now
        exchange.requester_confirmed_at = exchange.requester_confirmed_at or now
        if request is not None:
            request.status = ExchangeRequestStatus.accepted
        title = "Exchange resolved by moderation"
        body = "An administrator marked this exchange as completed."
    elif action == "cancel":
        for product in product_rows:
            if product.status in {ProductStatus.reserved}:
                product.status = ProductStatus.available
        exchange.status = ExchangeStatus.cancelled
        exchange.cancelled_at = now
        exchange.completed_at = None
        exchange.cancelled_by_id = admin.id
        if request is not None:
            request.status = ExchangeRequestStatus.cancelled
        title = "Exchange cancelled by moderation"
        body = "An administrator cancelled this exchange. Your listings are available again."
    else:
        for product in product_rows:
            if product.status in {ProductStatus.available}:
                product.status = ProductStatus.reserved
        exchange.status = ExchangeStatus.in_progress
        exchange.completed_at = None
        exchange.cancelled_at = None
        if request is not None:
            request.status = ExchangeRequestStatus.accepted
        title = "Exchange reopened by moderation"
        body = "An administrator reopened this exchange for the participants to finish."

    await notifications.create_notification(
        db,
        user_id=exchange.owner_id,
        type=NotificationType.exchange_completed
        if action == "complete"
        else NotificationType.exchange_cancelled,
        title=title,
        body=body,
        link=f"/exchanges/{exchange.id}",
        data={"exchange_id": str(exchange.id)},
    )
    await notifications.create_notification(
        db,
        user_id=exchange.requester_id,
        type=NotificationType.exchange_completed
        if action == "complete"
        else NotificationType.exchange_cancelled,
        title=title,
        body=body,
        link=f"/exchanges/{exchange.id}",
        data={"exchange_id": str(exchange.id)},
    )
    await audit(
        db,
        admin,
        f"exchange.{action}",
        "exchange",
        str(exchange.id),
        {"notes": notes},
    )
    await db.flush()
    result = await db.execute(
        select(Exchange).where(Exchange.id == exchange.id).options(*EXCHANGE_OPTIONS)
    )
    return serialize_exchange(result.unique().scalar_one(), False)
