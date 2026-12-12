from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.modules.moderation.models import AuditLog, Report


async def test_admin_can_resolve_disputed_exchange(
    client, user_factory, admin_factory, product_factory
):
    alice = await user_factory("admin-exchange-a")
    bharat = await user_factory("admin-exchange-b")
    admin = await admin_factory()
    alice_item = await product_factory(alice, title="Disputed item A")
    bharat_item = await product_factory(bharat, title="Disputed item B")

    request = await client.post(
        "/api/v1/exchange-requests",
        headers=alice["headers"],
        json={
            "requested_product_id": bharat_item["id"],
            "offered_product_id": alice_item["id"],
        },
    )
    assert request.status_code == 201, request.text
    exchange = await client.post(
        f"/api/v1/exchange-requests/{request.json()['id']}/accept",
        headers=bharat["headers"],
    )
    assert exchange.status_code == 200, exchange.text
    exchange_id = exchange.json()["id"]

    dispute = await client.post(
        f"/api/v1/exchanges/{exchange_id}/dispute",
        headers=alice["headers"],
        json={"reason": "The other item was not as described"},
    )
    assert dispute.status_code == 200
    assert dispute.json()["status"] == "disputed"

    monitored = await client.get(
        "/api/v1/admin/exchanges", headers=admin["headers"], params={"status": "disputed"}
    )
    assert monitored.status_code == 200
    assert monitored.json()["total"] == 1

    resolved = await client.patch(
        f"/api/v1/admin/exchanges/{exchange_id}",
        headers=admin["headers"],
        json={"action": "cancel", "notes": "Resolved in favour of both participants"},
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["status"] == "cancelled"

    for item in (alice_item, bharat_item):
        detail = await client.get(f"/api/v1/products/{item['id']}")
        assert detail.json()["product"]["status"] == "available"

    async with AsyncSessionLocal() as session:
        audit = await session.scalar(
            select(AuditLog).where(AuditLog.action == "exchange.cancel")
        )
        assert audit is not None

    non_admin = await client.patch(
        f"/api/v1/admin/exchanges/{exchange_id}",
        headers=alice["headers"],
        json={"action": "complete"},
    )
    assert non_admin.status_code == 403


async def test_report_flow_and_admin_removal(
    client, user_factory, admin_factory, product_factory
):
    reporter = await user_factory("reporter")
    owner = await user_factory("offender")
    admin = await admin_factory()
    product = await product_factory(owner, title="Suspicious gadget")

    report = await client.post(
        "/api/v1/reports",
        headers=reporter["headers"],
        json={
            "target_type": "product",
            "target_id": product["id"],
            "reason": "misleading_description",
            "description": "The photos do not match the description.",
        },
    )
    assert report.status_code == 201, report.text
    report_id = report.json()["id"]

    duplicate = await client.post(
        "/api/v1/reports",
        headers=reporter["headers"],
        json={
            "target_type": "product",
            "target_id": product["id"],
            "reason": "spam",
        },
    )
    assert duplicate.status_code == 409

    self_report = await client.post(
        "/api/v1/reports",
        headers=owner["headers"],
        json={
            "target_type": "product",
            "target_id": product["id"],
            "reason": "spam",
        },
    )
    assert self_report.status_code == 400

    forbidden = await client.get("/api/v1/admin/reports", headers=reporter["headers"])
    assert forbidden.status_code == 403

    listing = await client.get("/api/v1/admin/reports", headers=admin["headers"])
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["target_label"] == "Suspicious gadget"

    resolved = await client.patch(
        f"/api/v1/admin/reports/{report_id}",
        headers=admin["headers"],
        json={
            "status": "resolved",
            "admin_notes": "Confirmed misleading. Listing removed.",
            "remove_listing": True,
        },
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["status"] == "resolved"

    detail = await client.get(
        f"/api/v1/products/{product['id']}", headers=owner["headers"]
    )
    assert detail.json()["product"]["status"] == "removed"

    notification = await client.get(
        "/api/v1/notifications", headers=owner["headers"]
    )
    notification_types = [item["type"] for item in notification.json()["items"]]
    assert "listing_removed" in notification_types

    async with AsyncSessionLocal() as session:
        audit = await session.scalar(
            select(AuditLog).where(AuditLog.action == "report.update")
        )
        assert audit is not None
        stored_report = await session.get(Report, report_id)
        assert str(stored_report.resolved_by_id) == admin["id"]


async def test_admin_user_suspension(client, user_factory, admin_factory):
    admin = await admin_factory()
    target = await user_factory("suspendme")

    self_suspend = await client.patch(
        f"/api/v1/admin/users/{admin['id']}",
        headers=admin["headers"],
        json={"is_active": False},
    )
    assert self_suspend.status_code == 403

    users = await client.get(
        "/api/v1/admin/users", headers=admin["headers"], params={"q": target["email"]}
    )
    assert users.json()["total"] == 1

    suspended = await client.patch(
        f"/api/v1/admin/users/{target['id']}",
        headers=admin["headers"],
        json={"is_active": False},
    )
    assert suspended.status_code == 200
    assert suspended.json()["is_active"] is False

    blocked = await client.get("/api/v1/users/me", headers=target["headers"])
    assert blocked.status_code == 403

    login = await client.post(
        "/api/v1/auth/login",
        json={"email": target["email"], "password": "Passw0rd!"},
    )
    assert login.status_code == 403

    promoted = await client.patch(
        f"/api/v1/admin/users/{target['id']}",
        headers=admin["headers"],
        json={"role": "admin", "is_active": True},
    )
    assert promoted.json()["role"] == "admin"


async def test_admin_categories_and_stats(
    client, admin_factory, user_factory, product_factory
):
    admin = await admin_factory()
    created = await client.post(
        "/api/v1/admin/categories",
        headers=admin["headers"],
        json={"name": "Vintage Items", "icon": "watch", "sort_order": 2},
    )
    assert created.status_code == 201, created.text
    category_id = created.json()["id"]
    assert created.json()["slug"] == "vintage-items"

    updated = await client.patch(
        f"/api/v1/admin/categories/{category_id}",
        headers=admin["headers"],
        json={"name": "Vintage Collectibles"},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Vintage Collectibles"

    user = await user_factory("stats-user")
    product = await product_factory(
        user, title="Counted listing", category=type("C", (), {"id": category_id})()
    )

    stats = await client.get("/api/v1/admin/stats", headers=admin["headers"])
    assert stats.status_code == 200
    body = stats.json()
    assert body["users_total"] == 2
    assert body["listings_total"] == 1
    assert body["listings_available"] == 1
    assert body["pending_requests"] == 0

    blocked_delete = await client.delete(
        f"/api/v1/admin/categories/{category_id}", headers=admin["headers"]
    )
    assert blocked_delete.status_code == 400

    admins_products = await client.get(
        "/api/v1/admin/products", headers=admin["headers"]
    )
    assert admins_products.json()["total"] == 1

    removed = await client.patch(
        f"/api/v1/admin/products/{product['id']}",
        headers=admin["headers"],
        json={"status": "removed", "reason": "Policy violation"},
    )
    assert removed.status_code == 200

    detail = await client.get(
        f"/api/v1/products/{product['id']}", headers=user["headers"]
    )
    assert detail.json()["product"]["status"] == "removed"

    second_category = await client.post(
        "/api/v1/admin/categories",
        headers=admin["headers"],
        json={"name": "Temporary"},
    )
    deleted = await client.delete(
        f"/api/v1/admin/categories/{second_category.json()['id']}",
        headers=admin["headers"],
    )
    assert deleted.status_code == 200


async def test_report_user_and_message(client, user_factory, product_factory):
    alice = await user_factory("report-a")
    bharat = await user_factory("report-b")
    alice_item = await product_factory(alice)
    bharat_item = await product_factory(bharat)
    request = await client.post(
        "/api/v1/exchange-requests",
        headers=alice["headers"],
        json={
            "requested_product_id": bharat_item["id"],
            "offered_product_id": alice_item["id"],
        },
    )
    conversation_id = request.json()["conversation_id"]
    message = await client.post(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=alice["headers"],
        json={"content": "Something inappropriate"},
    )
    message_id = message.json()["id"]

    user_report = await client.post(
        "/api/v1/reports",
        headers=bharat["headers"],
        json={
            "target_type": "user",
            "target_id": alice["id"],
            "reason": "harassment",
        },
    )
    assert user_report.status_code == 201, user_report.text

    message_report = await client.post(
        "/api/v1/reports",
        headers=bharat["headers"],
        json={
            "target_type": "message",
            "target_id": message_id,
            "reason": "harassment",
        },
    )
    assert message_report.status_code == 201, message_report.text
    assert message_report.json()["target_label"] == "Chat message"

    cannot_report_own = await client.post(
        "/api/v1/reports",
        headers=alice["headers"],
        json={
            "target_type": "message",
            "target_id": message_id,
            "reason": "spam",
        },
    )
    assert cannot_report_own.status_code == 400
