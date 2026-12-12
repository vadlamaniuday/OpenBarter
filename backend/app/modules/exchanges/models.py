import enum
from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    String,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.modules.products.models import Product


class ExchangeRequestStatus(str, enum.Enum):
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"
    withdrawn = "withdrawn"
    cancelled = "cancelled"
    expired = "expired"


class ExchangeStatus(str, enum.Enum):
    in_progress = "in_progress"
    completed = "completed"
    cancelled = "cancelled"
    disputed = "disputed"


def _enum(enum_cls: type[enum.Enum], name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        values_callable=lambda values: [item.value for item in values],
    )


class ExchangeRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "exchange_requests"
    __table_args__ = (
        CheckConstraint("offered_product_id <> requested_product_id", name="distinct_products"),
        CheckConstraint("requester_id <> owner_id", name="distinct_participants"),
        Index(
            "ix_exchange_requests_one_pending_per_pair",
            "offered_product_id",
            "requested_product_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
        Index(
            "ix_exchange_requests_one_pending_per_target",
            "requester_id",
            "requested_product_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )

    requester_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    offered_product_id: Mapped[UUID] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    requested_product_id: Mapped[UUID] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    status: Mapped[ExchangeRequestStatus] = mapped_column(
        _enum(ExchangeRequestStatus, "exchange_request_status"),
        default=ExchangeRequestStatus.pending,
        nullable=False,
        index=True,
    )
    message: Mapped[str | None] = mapped_column(Text)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    requester: Mapped["User"] = relationship(foreign_keys=[requester_id])  # noqa: F821
    owner: Mapped["User"] = relationship(foreign_keys=[owner_id])  # noqa: F821
    offered_product: Mapped["Product"] = relationship(foreign_keys=[offered_product_id])
    requested_product: Mapped["Product"] = relationship(foreign_keys=[requested_product_id])
    conversation: Mapped["Conversation | None"] = relationship(  # noqa: F821
        back_populates="exchange_request", uselist=False
    )
    exchange: Mapped["Exchange | None"] = relationship(  # noqa: F821
        back_populates="exchange_request", uselist=False
    )


class Exchange(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "exchanges"
    __table_args__ = (
        CheckConstraint("product_a_id <> product_b_id", name="distinct_products"),
        CheckConstraint("requester_id <> owner_id", name="distinct_participants"),
    )

    exchange_request_id: Mapped[UUID] = mapped_column(
        ForeignKey("exchange_requests.id", ondelete="RESTRICT"),
        nullable=False,
        unique=True,
    )
    product_a_id: Mapped[UUID] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_b_id: Mapped[UUID] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    requester_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    status: Mapped[ExchangeStatus] = mapped_column(
        _enum(ExchangeStatus, "exchange_status"),
        default=ExchangeStatus.in_progress,
        nullable=False,
        index=True,
    )
    owner_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    requester_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_by_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    dispute_reason: Mapped[str | None] = mapped_column(Text)

    exchange_request: Mapped["ExchangeRequest"] = relationship(back_populates="exchange")
    product_a: Mapped["Product"] = relationship(foreign_keys=[product_a_id])
    product_b: Mapped["Product"] = relationship(foreign_keys=[product_b_id])
    owner: Mapped["User"] = relationship(foreign_keys=[owner_id])  # noqa: F821
    requester: Mapped["User"] = relationship(foreign_keys=[requester_id])  # noqa: F821
    reviews: Mapped[list["Review"]] = relationship(  # noqa: F821
        back_populates="exchange", cascade="all, delete-orphan"
    )
