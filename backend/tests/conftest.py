"""Test environment.

A real PostgreSQL instance is started through the `pgserver` package so the
suite exercises PostgreSQL-specific behaviour (row locks, partial indexes,
ILIKE, CHECK constraints) instead of an in-memory substitute.
"""

import asyncio
import os
import shutil
from pathlib import Path
from uuid import uuid4

import pgserver
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

TEST_PG_DIR = Path("/tmp/opencode/openbarter_pg_tests")
TEST_DB = "openbarter_test"
TEST_MEDIA = Path("/tmp/opencode/openbarter_test_media")
TEST_PG_DIR.mkdir(parents=True, exist_ok=True)
shutil.rmtree(TEST_MEDIA, ignore_errors=True)
TEST_MEDIA.mkdir(parents=True, exist_ok=True)

server = pgserver.get_server(TEST_PG_DIR, cleanup_mode=None)
try:
    server.psql(f"CREATE DATABASE {TEST_DB};")
except Exception:  # noqa: BLE001 - database already exists on repeat runs
    pass

os.environ["DATABASE_URL"] = (
    f"postgresql+asyncpg://postgres@/{TEST_DB}?host={TEST_PG_DIR}"
)
os.environ["ENVIRONMENT"] = "test"
os.environ["DEBUG"] = "true"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production-1234567890"
os.environ["MEDIA_ROOT"] = str(TEST_MEDIA)
os.environ["STORAGE_BACKEND"] = "local"
os.environ["ADMIN_EMAIL"] = "admin@example.com"
os.environ["ADMIN_PASSWORD"] = "AdminPass123"
os.environ["CHAT_RATE_LIMIT_PER_MINUTE"] = "60"

from app.core.database import AsyncSessionLocal, Base, engine  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.modules.categories.models import Category  # noqa: E402
from app.modules.users.models import User, UserRole  # noqa: E402

PASSWORD = "Passw0rd!"


@pytest.fixture(scope="session", autouse=True)
def init_schema():
    async def _run() -> None:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.drop_all)
            await connection.run_sync(Base.metadata.create_all)

    asyncio.run(_run())
    yield


@pytest.fixture(autouse=True)
def clean_database(init_schema):
    async def _truncate() -> None:
        names = ", ".join(f'"{table.name}"' for table in Base.metadata.sorted_tables)
        async with engine.begin() as connection:
            await connection.execute(text("SET LOCAL lock_timeout = '10s'"))
            await connection.execute(text(f"TRUNCATE {names} CASCADE"))

    asyncio.run(_truncate())
    yield


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as http:
        yield http


@pytest.fixture
def user_factory(client):
    async def _create(name: str = "user", password: str = PASSWORD) -> dict:
        email = f"{name}-{uuid4().hex[:10]}@example.com"
        response = await client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "password": password,
                "full_name": f"{name.title()} Test",
                "city": "Bengaluru",
                "locality": "Indiranagar",
            },
        )
        assert response.status_code == 201, response.text
        data = response.json()
        return {
            "id": data["user"]["id"],
            "email": email,
            "password": password,
            "token": data["access_token"],
            "headers": {"Authorization": f"Bearer {data['access_token']}"},
        }

    return _create


@pytest.fixture
def category_factory():
    async def _create(name: str | None = None) -> Category:
        label = name or f"Category {uuid4().hex[:6]}"
        async with AsyncSessionLocal() as session:
            category = Category(
                name=label,
                slug=label.lower().replace(" ", "-"),
                icon="package",
            )
            session.add(category)
            await session.commit()
            await session.refresh(category)
            return category

    return _create


@pytest.fixture
def admin_factory(client):
    async def _create() -> dict:
        email = f"admin-{uuid4().hex[:8]}@example.com"
        async with AsyncSessionLocal() as session:
            admin = User(
                email=email,
                hashed_password=hash_password(PASSWORD),
                full_name="Admin Tester",
                city="Bengaluru",
                locality="MG Road",
                role=UserRole.admin,
                is_email_verified=True,
            )
            session.add(admin)
            await session.commit()
        response = await client.post(
            "/api/v1/auth/login", json={"email": email, "password": PASSWORD}
        )
        assert response.status_code == 200, response.text
        data = response.json()
        return {
            "id": data["user"]["id"],
            "email": email,
            "headers": {"Authorization": f"Bearer {data['access_token']}"},
        }

    return _create


@pytest.fixture
def product_factory(client, category_factory):
    async def _create(user: dict, title: str = "Test product", **overrides) -> dict:
        category = overrides.pop("category", None) or await category_factory()
        payload = {
            "title": title,
            "description": "A clean, well maintained item offered for barter.",
            "category_id": str(category.id),
            "condition": "good",
            "reference_value": 500,
            "city": "Bengaluru",
            "locality": "Indiranagar",
            "looking_for": "Something equally useful",
        }
        payload.update(overrides)
        response = await client.post(
            "/api/v1/products", headers=user["headers"], json=payload
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _create


async def create_admin_directly() -> dict:
    email = "admin@example.com"
    async with AsyncSessionLocal() as session:
        admin = User(
            email=email,
            hashed_password=hash_password("AdminPass123"),
            full_name="Admin",
            city="Bengaluru",
            locality="MG Road",
            role=UserRole.admin,
            is_email_verified=True,
        )
        session.add(admin)
        await session.commit()
    return {"email": email, "password": "AdminPass123"}
