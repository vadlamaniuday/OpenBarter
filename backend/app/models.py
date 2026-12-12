"""Imports every SQLAlchemy model so the mapper registry is complete.

Used by Alembic, the test suite and the admin/seed tooling.
"""

from app.core.database import Base  # noqa: F401
from app.modules.auth.models import RefreshSession  # noqa: F401
from app.modules.categories.models import Category  # noqa: F401
from app.modules.chat.models import (  # noqa: F401
    Conversation,
    ConversationParticipant,
    Message,
)
from app.modules.exchanges.models import Exchange, ExchangeRequest  # noqa: F401
from app.modules.moderation.models import AuditLog, Report  # noqa: F401
from app.modules.notifications.models import Notification  # noqa: F401
from app.modules.products.models import Product, ProductImage  # noqa: F401
from app.modules.reviews.models import Review  # noqa: F401
from app.modules.users.models import User  # noqa: F401
