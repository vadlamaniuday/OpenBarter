import time
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.config import settings
from tests.conftest import PASSWORD


async def test_register_login_and_profile(client, user_factory):
    user = await user_factory("asha")
    response = await client.get("/api/v1/users/me", headers=user["headers"])
    assert response.status_code == 200
    body = response.json()
    assert body["email"] == user["email"]
    assert body["full_name"] == "Asha Test"
    assert body["role"] == "user"
    assert body["completed_exchanges"] == 0

    login = await client.post(
        "/api/v1/auth/login", json={"email": user["email"], "password": PASSWORD}
    )
    assert login.status_code == 200
    assert login.json()["access_token"]


async def test_duplicate_email_rejected(client, user_factory):
    user = await user_factory("dupe")
    response = await client.post(
        "/api/v1/auth/register",
        json={
            "email": user["email"],
            "password": PASSWORD,
            "full_name": "Another Person",
            "city": "Bengaluru",
            "locality": "Jayanagar",
        },
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "email_taken"


async def test_invalid_credentials(client, user_factory):
    user = await user_factory("wrongpass")
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": user["email"], "password": "Incorrect123"},
    )
    assert response.status_code == 401

    missing = await client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "Incorrect123"},
    )
    assert missing.status_code == 401


async def test_weak_password_validation(client):
    response = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "weak@example.com",
            "password": "onlyletters",
            "full_name": "Weak Password",
            "city": "Bengaluru",
            "locality": "Indiranagar",
        },
    )
    assert response.status_code == 422


async def test_unauthorized_access(client):
    assert (await client.get("/api/v1/users/me")).status_code == 401
    assert (await client.get("/api/v1/conversations")).status_code == 401
    assert (await client.get("/api/v1/dashboard/summary")).status_code == 401
    assert (await client.get("/api/v1/admin/stats")).status_code == 401


async def test_expired_access_token(client, user_factory):
    user = await user_factory("expired")
    expired = jwt.encode(
        {
            "sub": user["id"],
            "role": "user",
            "type": "access",
            "exp": datetime.now(UTC) - timedelta(minutes=5),
        },
        settings.secret_key,
        algorithm=settings.jwt_algorithm,
    )
    response = await client.get(
        "/api/v1/users/me", headers={"Authorization": f"Bearer {expired}"}
    )
    assert response.status_code == 401


async def test_refresh_rotation_and_reuse_detection(client, user_factory):
    await user_factory("rotate")
    first_cookie = client.cookies.get(settings.refresh_cookie_name)
    assert first_cookie

    refreshed = await client.post("/api/v1/auth/refresh")
    assert refreshed.status_code == 200
    second_cookie = client.cookies.get(settings.refresh_cookie_name)
    assert second_cookie and second_cookie != first_cookie

    # Replaying the old refresh token must fail and revoke the family.
    client.cookies.delete(settings.refresh_cookie_name)
    replay = await client.post(
        "/api/v1/auth/refresh",
        cookies={settings.refresh_cookie_name: first_cookie},
    )
    assert replay.status_code == 401

    client.cookies.delete(settings.refresh_cookie_name)
    after_reuse = await client.post("/api/v1/auth/refresh")
    assert after_reuse.status_code == 401


async def test_logout_revokes_refresh_token(client, user_factory):
    await user_factory("logout")
    cookie = client.cookies.get(settings.refresh_cookie_name)
    logout = await client.post("/api/v1/auth/logout")
    assert logout.status_code == 200

    replay = await client.post(
        "/api/v1/auth/refresh", cookies={settings.refresh_cookie_name: cookie}
    )
    assert replay.status_code == 401


async def test_forgot_and_reset_password(client, user_factory):
    user = await user_factory("forgot")
    response = await client.post(
        "/api/v1/auth/forgot-password", json={"email": user["email"]}
    )
    assert response.status_code == 200
    token = response.json()["reset_token"]
    assert token

    reset = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": token, "password": "BrandNew123"},
    )
    assert reset.status_code == 200

    old_login = await client.post(
        "/api/v1/auth/login", json={"email": user["email"], "password": PASSWORD}
    )
    assert old_login.status_code == 401
    new_login = await client.post(
        "/api/v1/auth/login", json={"email": user["email"], "password": "BrandNew123"}
    )
    assert new_login.status_code == 200

    unknown = await client.post(
        "/api/v1/auth/forgot-password", json={"email": "missing@example.com"}
    )
    assert unknown.status_code == 200
    assert unknown.json()["reset_token"] is None
