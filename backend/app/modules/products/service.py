from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.common.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.core.config import settings
from app.core.storage import storage
from app.modules.categories.models import Category
from app.modules.products.models import (
    Product,
    ProductCondition,
    ProductImage,
    ProductStatus,
)
from app.modules.products.schemas import (
    ProductBrief,
    ProductCreate,
    ProductImageOut,
    ProductListItem,
    ProductOut,
    ProductUpdate,
)
from app.modules.users.models import User, UserRole
from app.modules.users.schemas import UserSummary

PROHIBITED_KEYWORDS = {
    "firearm",
    "gun",
    "ammunition",
    "explosive",
    "narcotic",
    "cocaine",
    "heroin",
    "methamphetamine",
    "prescription medicine",
    "stolen",
    "counterfeit",
    "human organ",
    "live animal",
    "adult content",
    "pornography",
}

OWNER_STATUS_CHOICES = {
    ProductStatus.draft,
    ProductStatus.available,
    ProductStatus.archived,
}


def assert_allowed_content(*values: str | None) -> None:
    text = " ".join(value.lower() for value in values if value)
    for keyword in PROHIBITED_KEYWORDS:
        if keyword in text:
            raise BadRequestError(
                f"Listings containing prohibited items are not allowed (matched: {keyword})"
            )


def _first_image(product: Product) -> ProductImage | None:
    return product.images[0] if product.images else None


def _category_summary(category: Category) -> dict:
    return {
        "id": category.id,
        "name": category.name,
        "slug": category.slug,
        "description": category.description,
        "icon": category.icon,
        "is_active": category.is_active,
        "sort_order": category.sort_order,
        "product_count": 0,
    }


def _money(value: Decimal | None) -> Decimal | None:
    if value is None:
        return None
    return Decimal(value).quantize(Decimal("0.01"))


def product_brief(product: Product) -> ProductBrief:
    image = _first_image(product)
    return ProductBrief(
        id=product.id,
        title=product.title,
        city=product.city,
        locality=product.locality,
        status=product.status,
        reference_value=_money(product.reference_value),
        thumbnail_url=image.thumbnail_url or image.url if image else None,
    )


def product_list_item(product: Product) -> ProductListItem:
    image = _first_image(product)
    return ProductListItem(
        id=product.id,
        title=product.title,
        description=product.description,
        condition=product.condition,
        reference_value=_money(product.reference_value),
        city=product.city,
        locality=product.locality,
        status=product.status,
        created_at=product.created_at,
        owner=UserSummary(
            id=product.owner.id,
            full_name=product.owner.full_name,
            avatar_url=product.owner.avatar_url,
            city=product.owner.city,
            locality=product.owner.locality,
        ),
        category=_category_summary(product.category),
        thumbnail_url=image.thumbnail_url or image.url if image else None,
        image_count=len(product.images),
    )


def product_out(product: Product) -> ProductOut:
    return ProductOut(
        id=product.id,
        title=product.title,
        description=product.description,
        condition=product.condition,
        reference_value=_money(product.reference_value),
        city=product.city,
        locality=product.locality,
        looking_for=product.looking_for,
        status=product.status,
        views_count=product.views_count,
        created_at=product.created_at,
        updated_at=product.updated_at,
        owner=UserSummary(
            id=product.owner.id,
            full_name=product.owner.full_name,
            avatar_url=product.owner.avatar_url,
            city=product.owner.city,
            locality=product.owner.locality,
        ),
        category=_category_summary(product.category),
        images=[
            ProductImageOut(
                id=image.id,
                url=image.url,
                thumbnail_url=image.thumbnail_url,
                position=image.position,
            )
            for image in product.images
        ],
    )


async def _get_loaded(db: AsyncSession, product_id: UUID) -> Product:
    result = await db.execute(
        select(Product)
        .where(Product.id == product_id)
        .options(
            joinedload(Product.owner),
            joinedload(Product.category),
            selectinload(Product.images),
        )
    )
    product = result.unique().scalar_one_or_none()
    if product is None:
        raise NotFoundError("Listing not found")
    return product


async def get_product_or_404(db: AsyncSession, product_id: UUID) -> Product:
    return await _get_loaded(db, product_id)


async def get_product_for_viewer(
    db: AsyncSession, product_id: UUID, viewer: User | None, increment_view: bool = True
) -> Product:
    product = await _get_loaded(db, product_id)
    is_owner = viewer is not None and viewer.id == product.owner_id
    is_admin = viewer is not None and viewer.role == UserRole.admin
    if product.status in {ProductStatus.removed, ProductStatus.archived} and not (
        is_owner or is_admin
    ):
        raise NotFoundError("Listing not found")
    if product.status == ProductStatus.draft and not (is_owner or is_admin):
        raise NotFoundError("Listing not found")
    if increment_view and not is_owner:
        new_count = await db.scalar(
            Product.__table__.update()
            .where(Product.id == product.id)
            .values(views_count=Product.views_count + 1)
            .returning(Product.views_count)
        )
        if new_count is not None:
            product.views_count = int(new_count)
    return product


async def create_product(db: AsyncSession, owner: User, payload: ProductCreate) -> Product:
    category = await db.get(Category, payload.category_id)
    if category is None or not category.is_active:
        raise BadRequestError("Please choose a valid category")
    assert_allowed_content(payload.title, payload.description, payload.looking_for)
    product = Product(
        owner_id=owner.id,
        category_id=category.id,
        title=payload.title,
        description=payload.description,
        condition=payload.condition,
        reference_value=payload.reference_value,
        city=payload.city,
        locality=payload.locality,
        looking_for=payload.looking_for,
        status=payload.status,
    )
    db.add(product)
    await db.flush()
    return await _get_loaded(db, product.id)


async def update_product(
    db: AsyncSession, product: Product, actor: User, payload: ProductUpdate
) -> Product:
    if product.owner_id != actor.id and actor.role != UserRole.admin:
        raise ForbiddenError("Only the owner can edit this listing")
    if product.status in {ProductStatus.exchanged, ProductStatus.removed}:
        raise BadRequestError("Exchanged or removed listings cannot be edited")

    data = payload.model_dump(exclude_unset=True)
    new_status = data.pop("status", None)
    if new_status is not None:
        if product.status == ProductStatus.reserved and new_status != product.status:
            raise BadRequestError(
                "Complete or cancel the active exchange before changing this listing's status"
            )
        if actor.role != UserRole.admin and new_status not in OWNER_STATUS_CHOICES:
            raise BadRequestError(
                "Owners can only move listings between draft, available and archived"
            )
        if new_status == ProductStatus.archived:
            product.archived_at = datetime.now(UTC)
        elif new_status == ProductStatus.available:
            product.archived_at = None
        product.status = new_status

    if "category_id" in data and data["category_id"] is not None:
        category = await db.get(Category, data["category_id"])
        if category is None or not category.is_active:
            raise BadRequestError("Please choose a valid category")

    assert_allowed_content(
        data.get("title", product.title),
        data.get("description", product.description),
        data.get("looking_for", product.looking_for),
    )
    for field, value in data.items():
        setattr(product, field, value)
    await db.flush()
    return await _get_loaded(db, product.id)


async def archive_product(db: AsyncSession, product: Product, actor: User) -> Product:
    if product.owner_id != actor.id and actor.role != UserRole.admin:
        raise ForbiddenError("Only the owner can archive this listing")
    if product.status == ProductStatus.reserved:
        raise BadRequestError("Cancel the active exchange before archiving this listing")
    if product.status == ProductStatus.exchanged:
        raise BadRequestError("Exchanged listings cannot be archived")
    product.status = ProductStatus.archived
    product.archived_at = datetime.now(UTC)
    await db.flush()
    return product


async def add_image(
    db: AsyncSession,
    product: Product,
    actor: User,
    data: bytes,
    content_type: str,
) -> ProductImage:
    if product.owner_id != actor.id:
        raise ForbiddenError("Only the owner can add images")
    if product.status in {ProductStatus.exchanged, ProductStatus.removed}:
        raise BadRequestError("Images cannot be added to this listing")
    existing = await db.scalar(
        select(func.count()).select_from(ProductImage).where(
            ProductImage.product_id == product.id
        )
    )
    if (existing or 0) >= settings.max_images_per_product:
        raise BadRequestError(
            f"A listing can have at most {settings.max_images_per_product} images"
        )
    stored = await storage.save(f"products/{product.id}", data, content_type)
    image = ProductImage(
        product_id=product.id,
        url=stored.url,
        thumbnail_url=stored.thumbnail_url,
        storage_key=stored.storage_key,
        position=int(existing or 0),
    )
    db.add(image)
    await db.flush()
    return image


async def delete_image(
    db: AsyncSession, product: Product, actor: User, image_id: UUID
) -> None:
    if product.owner_id != actor.id:
        raise ForbiddenError("Only the owner can remove images")
    image = await db.get(ProductImage, image_id)
    if image is None or image.product_id != product.id:
        raise NotFoundError("Image not found")
    await db.delete(image)
    await db.flush()
    await storage.delete(image.storage_key)


async def list_products(
    db: AsyncSession,
    *,
    page: int,
    page_size: int,
    q: str | None = None,
    category_id: UUID | None = None,
    condition: ProductCondition | None = None,
    city: str | None = None,
    locality: str | None = None,
    min_value: float | None = None,
    max_value: float | None = None,
    status: ProductStatus | None = None,
    owner_id: UUID | None = None,
    viewer: User | None = None,
    include_non_public: bool = False,
    sort: str = "newest",
) -> tuple[list[ProductListItem], int]:
    conditions = []

    if include_non_public:
        if viewer is None:
            raise ForbiddenError("Authentication required")
        if owner_id and viewer.id != owner_id and viewer.role != UserRole.admin:
            raise ForbiddenError("You cannot view these listings")
        if status:
            conditions.append(Product.status == status)
    elif owner_id and viewer and (viewer.id == owner_id or viewer.role == UserRole.admin):
        if status:
            conditions.append(Product.status == status)
        else:
            conditions.append(Product.status != ProductStatus.removed)
    else:
        if status and status == ProductStatus.available:
            conditions.append(Product.status == ProductStatus.available)
        else:
            conditions.append(Product.status == ProductStatus.available)

    if q:
        pattern = f"%{q.strip()}%"
        conditions.append(
            or_(Product.title.ilike(pattern), Product.description.ilike(pattern))
        )
    if category_id:
        conditions.append(Product.category_id == category_id)
    if condition:
        conditions.append(Product.condition == condition)
    if city:
        conditions.append(Product.city.ilike(f"%{city.strip()}%"))
    if locality:
        conditions.append(Product.locality.ilike(f"%{locality.strip()}%"))
    if min_value is not None:
        conditions.append(Product.reference_value >= min_value)
    if max_value is not None:
        conditions.append(Product.reference_value <= max_value)
    if owner_id:
        conditions.append(Product.owner_id == owner_id)

    count_query = select(func.count()).select_from(Product)
    if conditions:
        count_query = count_query.where(*conditions)
    total = int(await db.scalar(count_query) or 0)

    query = (
        select(Product)
        .options(
            joinedload(Product.owner),
            joinedload(Product.category),
            selectinload(Product.images),
        )
        .where(*conditions)
    )
    if sort == "oldest":
        query = query.order_by(Product.created_at.asc())
    elif sort == "value_asc":
        query = query.order_by(Product.reference_value.asc().nullslast())
    elif sort == "value_desc":
        query = query.order_by(Product.reference_value.desc().nullslast())
    else:
        query = query.order_by(Product.created_at.desc())

    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    products = result.unique().scalars().all()
    return [product_list_item(product) for product in products], total


async def related_products(
    db: AsyncSession, product: Product, limit: int = 4
) -> list[ProductListItem]:
    query = (
        select(Product)
        .options(
            joinedload(Product.owner),
            joinedload(Product.category),
            selectinload(Product.images),
        )
        .where(
            Product.id != product.id,
            Product.category_id == product.category_id,
            Product.status == ProductStatus.available,
        )
        .order_by(Product.created_at.desc())
        .limit(limit)
    )
    result = await db.execute(query)
    return [product_list_item(item) for item in result.unique().scalars().all()]
