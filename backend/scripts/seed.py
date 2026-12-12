"""Seed local development data. Never run this against production."""

import asyncio
import io
import random
from decimal import Decimal
from pathlib import Path

from PIL import Image, ImageDraw
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.modules.categories.models import Category
from app.modules.products.models import Product, ProductCondition, ProductImage, ProductStatus
from app.modules.users.models import User, UserRole

CATEGORIES = [
    ("Electronics", "smartphone", "Phones, laptops, audio and gadgets"),
    ("Books", "book-open", "Fiction, non-fiction, textbooks and comics"),
    ("Home and Kitchen", "cooking-pot", "Cookware, decor and home essentials"),
    ("Clothing and Accessories", "shirt", "Apparel, bags and accessories"),
    ("Furniture", "armchair", "Desks, chairs, storage and more"),
    ("Sports and Fitness", "dumbbell", "Equipment and activewear"),
    ("Toys and Games", "gamepad-2", "Board games, puzzles and toys"),
    ("Beauty and Personal Care", "sparkles", "Skincare, haircare and grooming"),
    ("Mobile Accessories", "cable", "Cases, chargers, cables and stands"),
    ("Stationery", "pencil", "Notebooks, pens and desk supplies"),
    ("Other", "package", "Anything that does not fit elsewhere"),
]

DEMO_USERS = [
    ("aarav@demo.openbarter.dev", "Aarav Sharma", "Indiranagar", "9350011223"),
    ("diya@demo.openbarter.dev", "Diya Nair", "Koramangala", "9350011224"),
    ("rohan@demo.openbarter.dev", "Rohan Mehta", "HSR Layout", "9350011225"),
    ("ananya@demo.openbarter.dev", "Ananya Rao", "Jayanagar", "9350011226"),
]

PRODUCTS = [
    ("AAA batteries (pack of 10)", "Electronics", ProductCondition.new, Decimal("80"), "Indiranagar", "Unopened AAA batteries. I ordered the wrong size and cannot return them.", "AA batteries, rechargeable preferred"),
    ("Kindle Paperwhite (10th gen)", "Electronics", ProductCondition.good, Decimal("6500"), "Koramangala", "Works perfectly, minor scratch on the back. Includes a plain black cover.", "A tablet, Bluetooth speaker, or a good desk lamp"),
    ("Atomic Habits — hardcover", "Books", ProductCondition.like_new, Decimal("450"), "Indiranagar", "Read once. No markings or dog-eared pages.", "Any two fiction novels in good condition"),
    ("Cast iron skillet, 10 inch", "Home and Kitchen", ProductCondition.good, Decimal("1200"), "HSR Layout", "Well seasoned and ready to cook. Moving out and downsizing my kitchen.", "A pressure cooker or a set of stainless steel pans"),
    ("Nike running shoes, UK 9", "Sports and Fitness", ProductCondition.fair, Decimal("2200"), "Jayanagar", "Comfortable daily trainers. Some sole wear but plenty of life left.", "Badminton racket or a yoga mat set"),
    ("Study desk, solid wood", "Furniture", ProductCondition.good, Decimal("3500"), "Koramangala", "120x60cm desk with a small drawer. One leg has a cosmetic dent.", "A bookshelf or an office chair"),
    ("USB-C fast charger, 65W", "Mobile Accessories", ProductCondition.new, Decimal("1500"), "Indiranagar", "Sealed box, spare gift. Supports PD 3.0 and comes with a cable.", "Wireless earbuds or a power bank"),
    ("Sony WH-CH510 headphones", "Electronics", ProductCondition.good, Decimal("1800"), "HSR Layout", "Around 20 hours of battery life. Ear pads are clean.", "A mechanical keyboard or a webcam"),
    ("Catan board game", "Toys and Games", ProductCondition.like_new, Decimal("1600"), "Jayanagar", "Complete set, played three times. All pieces accounted for.", "Any cooperative board game"),
    ("Parker fountain pen", "Stationery", ProductCondition.new, Decimal("700"), "Koramangala", "Unused gift, includes converter and two ink cartridges.", "A hardcover notebook or art supplies"),
    ("Ceramic planter set", "Home and Kitchen", ProductCondition.good, Decimal("600"), "Indiranagar", "Set of three planters, 4 to 6 inches. No cracks.", "Indoor plants or a watering can"),
    ("Yoga mat, 6mm", "Sports and Fitness", ProductCondition.like_new, Decimal("900"), "HSR Layout", "Used for a month. Clean and rolled with a strap.", "Dumbbells or resistance bands"),
]

COLORS = [
    (22, 93, 74),
    (59, 89, 82),
    (169, 132, 88),
    (70, 96, 120),
    (122, 90, 92),
    (94, 112, 74),
]


def _placeholder(label: str, color: tuple[int, int, int]) -> bytes:
    image = Image.new("RGB", (1200, 900), color)
    draw = ImageDraw.Draw(image)
    draw.rectangle([40, 40, 1160, 860], outline=(255, 255, 255), width=3)
    words = label.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) > 22:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    y = 380
    for line in lines[:4]:
        draw.text((90, y), line, fill=(250, 248, 242))
        y += 70
    draw.text((90, 800), "OpenBarter demo listing", fill=(230, 225, 215))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=85)
    return buffer.getvalue()


async def seed() -> None:
    if settings.is_production:
        raise SystemExit("Refusing to seed production. Set ENVIRONMENT=development.")
    async with AsyncSessionLocal() as db:
        categories: dict[str, Category] = {}
        for index, (name, icon, description) in enumerate(CATEGORIES):
            category = await db.scalar(select(Category).where(Category.name == name))
            if category is None:
                category = Category(
                    name=name,
                    slug=name.lower().replace(" and ", "-").replace(" ", "-"),
                    description=description,
                    icon=icon,
                    sort_order=index,
                )
                db.add(category)
                await db.flush()
            categories[name] = category

        admin = await db.scalar(select(User).where(User.email == settings.admin_email))
        if admin is None:
            admin = User(
                email=settings.admin_email.lower(),
                hashed_password=hash_password(settings.admin_password),
                full_name=settings.admin_name,
                city=settings.default_city,
                locality="MG Road",
                role=UserRole.admin,
                is_email_verified=True,
            )
            db.add(admin)
            await db.flush()
            print(f"Created admin: {settings.admin_email} / {settings.admin_password}")

        users: list[User] = []
        for email, name, locality, phone in DEMO_USERS:
            user = await db.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(
                    email=email,
                    hashed_password=hash_password("Demo@12345"),
                    full_name=name,
                    phone=phone,
                    city=settings.default_city,
                    locality=locality,
                    bio="Local barter enthusiast. Happy to meet halfway!",
                    is_email_verified=True,
                )
                db.add(user)
                await db.flush()
            users.append(user)

        existing_products = int(
            (await db.scalar(select(Product.id).limit(1))) is not None
        )
        if existing_products:
            print("Products already exist; skipping demo listings.")
            await db.commit()
            return

        media_root = Path(settings.media_root).resolve()
        for index, (title, category_name, condition, value, locality, description, looking_for) in enumerate(PRODUCTS):
            owner = users[index % len(users)]
            product = Product(
                owner_id=owner.id,
                category_id=categories[category_name].id,
                title=title,
                description=description,
                condition=condition,
                reference_value=value,
                city=settings.default_city,
                locality=locality,
                looking_for=looking_for,
                status=ProductStatus.available,
            )
            db.add(product)
            await db.flush()
            color = COLORS[index % len(COLORS)]
            directory = media_root / "products" / str(product.id)
            directory.mkdir(parents=True, exist_ok=True)
            filename = f"{random.getrandbits(40):010x}.jpg"
            (directory / filename).write_bytes(_placeholder(title, color))
            thumb = f"{filename.rsplit('.', 1)[0]}_thumb.jpg"
            thumb_image = Image.open(io.BytesIO(_placeholder(title, color)))
            thumb_image.thumbnail((600, 600))
            thumb_image.save(directory / thumb, quality=80)
            db.add(
                ProductImage(
                    product_id=product.id,
                    url=f"{settings.media_url}/products/{product.id}/{filename}",
                    thumbnail_url=f"{settings.media_url}/products/{product.id}/{thumb}",
                    storage_key=f"products/{product.id}/{filename}",
                    position=0,
                )
            )
        await db.commit()
        print("Seed complete.")
        print(f"Admin login: {settings.admin_email} / {settings.admin_password}")
        print("Demo user login: aarav@demo.openbarter.dev / Demo@12345 (and diya, rohan, ananya)")


if __name__ == "__main__":
    asyncio.run(seed())
