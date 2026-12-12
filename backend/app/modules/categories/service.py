import re
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.exceptions import BadRequestError, ConflictError, NotFoundError
from app.modules.categories.models import Category
from app.modules.categories.schemas import CategoryCreate, CategoryOut, CategoryUpdate
from app.modules.products.models import Product, ProductStatus


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "category"


async def _unique_slug(db: AsyncSession, name: str, exclude_id: UUID | None = None) -> str:
    base = slugify(name)
    slug = base
    counter = 2
    while True:
        query = select(Category.id).where(Category.slug == slug)
        if exclude_id:
            query = query.where(Category.id != exclude_id)
        if not await db.scalar(query):
            return slug
        slug = f"{base}-{counter}"
        counter += 1


async def list_categories(
    db: AsyncSession, include_inactive: bool = False
) -> list[CategoryOut]:
    query = select(Category).order_by(Category.sort_order, Category.name)
    if not include_inactive:
        query = query.where(Category.is_active.is_(True))
    result = await db.execute(query)
    categories = result.scalars().all()

    counts_result = await db.execute(
        select(Product.category_id, func.count(Product.id))
        .where(Product.status == ProductStatus.available)
        .group_by(Product.category_id)
    )
    counts = {row[0]: row[1] for row in counts_result.all()}
    return [
        CategoryOut(
            id=category.id,
            name=category.name,
            slug=category.slug,
            description=category.description,
            icon=category.icon,
            is_active=category.is_active,
            sort_order=category.sort_order,
            product_count=int(counts.get(category.id, 0)),
        )
        for category in categories
    ]


async def create_category(db: AsyncSession, payload: CategoryCreate) -> Category:
    existing = await db.scalar(select(Category.id).where(Category.name == payload.name))
    if existing:
        raise ConflictError("A category with this name already exists")
    category = Category(
        name=payload.name,
        slug=await _unique_slug(db, payload.name),
        description=payload.description,
        icon=payload.icon,
        is_active=payload.is_active,
        sort_order=payload.sort_order,
    )
    db.add(category)
    await db.flush()
    return category


async def update_category(
    db: AsyncSession, category_id: UUID, payload: CategoryUpdate
) -> Category:
    category = await db.get(Category, category_id)
    if category is None:
        raise NotFoundError("Category not found")
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] != category.name:
        duplicate = await db.scalar(
            select(Category.id).where(
                Category.name == data["name"], Category.id != category.id
            )
        )
        if duplicate:
            raise ConflictError("A category with this name already exists")
        category.slug = await _unique_slug(db, data["name"], exclude_id=category.id)
    for field, value in data.items():
        setattr(category, field, value)
    await db.flush()
    return category


async def delete_category(db: AsyncSession, category_id: UUID) -> None:
    category = await db.get(Category, category_id)
    if category is None:
        raise NotFoundError("Category not found")
    product_count = await db.scalar(
        select(func.count()).select_from(Product).where(Product.category_id == category_id)
    )
    if product_count:
        raise BadRequestError(
            "This category still has listings. Deactivate it instead of deleting it."
        )
    await db.delete(category)
    await db.flush()
