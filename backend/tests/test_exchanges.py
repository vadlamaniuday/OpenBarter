import asyncio
from datetime import timedelta

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.security import utcnow
from app.modules.exchanges.models import ExchangeRequest


async def _request(client, requester, offered, requested):
    return await client.post(
        "/api/v1/exchange-requests",
        headers=requester["headers"],
        json={
            "requested_product_id": requested["id"],
            "offered_product_id": offered["id"],
            "message": "Would you like to trade?",
        },
    )


async def test_full_exchange_journey(client, user_factory, product_factory):
    alice = await user_factory("alice")
    bharat = await user_factory("bharat")
    alice_item = await product_factory(alice, title="AAA batteries")
    bharat_item = await product_factory(bharat, title="AA batteries")

    response = await _request(client, alice, alice_item, bharat_item)
    assert response.status_code == 201, response.text
    request = response.json()
    assert request["status"] == "pending"
    assert request["conversation_id"]
    request_id = request["id"]

    duplicate = await _request(client, alice, alice_item, bharat_item)
    assert duplicate.status_code == 409

    # A requester may only have one pending request per target listing.
    second_offer = await product_factory(alice, title="Spare charger")
    second_target_attempt = await _request(client, alice, second_offer, bharat_item)
    assert second_target_attempt.status_code == 409

    incoming = await client.get(
        "/api/v1/exchange-requests/incoming", headers=bharat["headers"]
    )
    assert incoming.json()["total"] == 1

    notifications = await client.get(
        "/api/v1/notifications", headers=bharat["headers"]
    )
    assert notifications.json()["total"] >= 1

    accepted = await client.post(
        f"/api/v1/exchange-requests/{request_id}/accept",
        headers=bharat["headers"],
    )
    assert accepted.status_code == 200, accepted.text
    exchange = accepted.json()
    assert exchange["status"] == "in_progress"
    exchange_id = exchange["id"]

    for item in (alice_item, bharat_item):
        detail = await client.get(f"/api/v1/products/{item['id']}")
        assert detail.json()["product"]["status"] == "reserved"

    reserved_status_change = await client.patch(
        f"/api/v1/products/{alice_item['id']}",
        headers=alice["headers"],
        json={"status": "available"},
    )
    assert reserved_status_change.status_code == 400

    first_confirm = await client.post(
        f"/api/v1/exchanges/{exchange_id}/confirm", headers=alice["headers"]
    )
    assert first_confirm.status_code == 200
    assert first_confirm.json()["status"] == "in_progress"
    assert first_confirm.json()["requester_confirmed_at"]

    second_confirm = await client.post(
        f"/api/v1/exchanges/{exchange_id}/confirm", headers=bharat["headers"]
    )
    assert second_confirm.status_code == 200
    assert second_confirm.json()["status"] == "completed"

    for item in (alice_item, bharat_item):
        detail = await client.get(f"/api/v1/products/{item['id']}")
        assert detail.json()["product"]["status"] == "exchanged"

    review = await client.post(
        f"/api/v1/exchanges/{exchange_id}/reviews",
        headers=alice["headers"],
        json={"rating": 5, "comment": "Smooth handover, thanks!"},
    )
    assert review.status_code == 201, review.text

    duplicate_review = await client.post(
        f"/api/v1/exchanges/{exchange_id}/reviews",
        headers=alice["headers"],
        json={"rating": 4},
    )
    assert duplicate_review.status_code == 409

    other_review = await client.post(
        f"/api/v1/exchanges/{exchange_id}/reviews",
        headers=bharat["headers"],
        json={"rating": 4},
    )
    assert other_review.status_code == 201

    summary = await client.get(f"/api/v1/users/{bharat['id']}/reviews/summary")
    assert summary.json()["review_count"] == 1
    assert summary.json()["average_rating"] == 5.0

    profile = await client.get(f"/api/v1/users/{bharat['id']}")
    assert profile.json()["completed_exchanges"] == 1
    assert profile.json()["average_rating"] == 5.0

    completed = await client.get(
        "/api/v1/exchanges", headers=alice["headers"], params={"status": "completed"}
    )
    assert completed.json()["total"] == 1
    assert completed.json()["items"][0]["my_review_submitted"] is True


async def test_accept_authorization_and_availability(
    client, user_factory, product_factory
):
    alice = await user_factory("authz-a")
    bharat = await user_factory("authz-b")
    stranger = await user_factory("authz-c")
    alice_item = await product_factory(alice)
    bharat_item = await product_factory(bharat)

    response = await _request(client, alice, alice_item, bharat_item)
    request_id = response.json()["id"]

    forbidden = await client.post(
        f"/api/v1/exchange-requests/{request_id}/accept",
        headers=stranger["headers"],
    )
    assert forbidden.status_code == 403

    # Offering someone else's listing is forbidden.
    hijack = await client.post(
        "/api/v1/exchange-requests",
        headers=stranger["headers"],
        json={
            "requested_product_id": bharat_item["id"],
            "offered_product_id": alice_item["id"],
        },
    )
    assert hijack.status_code == 403


async def test_double_reservation_is_prevented(
    client, user_factory, product_factory
):
    owner = await user_factory("reserve-owner")
    alice = await user_factory("reserve-a")
    chandra = await user_factory("reserve-c")
    wanted = await product_factory(owner, title="Wanted speaker")
    alice_item = await product_factory(alice, title="Alice keyboard")
    chandra_item = await product_factory(chandra, title="Chandra lamp")

    first = (await _request(client, alice, alice_item, wanted)).json()
    second = (await _request(client, chandra, chandra_item, wanted)).json()

    results = await asyncio.gather(
        client.post(
            f"/api/v1/exchange-requests/{first['id']}/accept",
            headers=owner["headers"],
        ),
        client.post(
            f"/api/v1/exchange-requests/{second['id']}/accept",
            headers=owner["headers"],
        ),
    )
    statuses = sorted(result.status_code for result in results)
    assert statuses == [200, 409], [result.text for result in results]

    detail = await client.get(f"/api/v1/products/{wanted['id']}")
    assert detail.json()["product"]["status"] == "reserved"

    # Exactly one request was accepted, the other can no longer be accepted.
    incoming = await client.get(
        "/api/v1/exchange-requests/incoming", headers=owner["headers"]
    )
    assert incoming.json()["total"] == 2


async def test_reject_and_withdraw(client, user_factory, product_factory):
    alice = await user_factory("reject-a")
    bharat = await user_factory("reject-b")
    alice_item = await product_factory(alice)
    bharat_item = await product_factory(bharat)

    response = await _request(client, alice, alice_item, bharat_item)
    request_id = response.json()["id"]
    rejected = await client.post(
        f"/api/v1/exchange-requests/{request_id}/reject",
        headers=bharat["headers"],
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"

    again = await client.post(
        f"/api/v1/exchange-requests/{request_id}/reject",
        headers=bharat["headers"],
    )
    assert again.status_code == 409

    # A rejected request frees the pair for a new request.
    second = await _request(client, alice, alice_item, bharat_item)
    assert second.status_code == 201
    withdrawn = await client.post(
        f"/api/v1/exchange-requests/{second.json()['id']}/withdraw",
        headers=alice["headers"],
    )
    assert withdrawn.status_code == 200
    assert withdrawn.json()["status"] == "withdrawn"

    owner_withdraw = await client.post(
        f"/api/v1/exchange-requests/{second.json()['id']}/withdraw",
        headers=bharat["headers"],
    )
    assert owner_withdraw.status_code == 409


async def test_cancel_exchange_releases_products(
    client, user_factory, product_factory
):
    alice = await user_factory("cancel-a")
    bharat = await user_factory("cancel-b")
    alice_item = await product_factory(alice)
    bharat_item = await product_factory(bharat)

    request = (await _request(client, alice, alice_item, bharat_item)).json()
    exchange = (
        await client.post(
            f"/api/v1/exchange-requests/{request['id']}/accept",
            headers=bharat["headers"],
        )
    ).json()

    cancelled = await client.post(
        f"/api/v1/exchanges/{exchange['id']}/cancel", headers=alice["headers"]
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    for item in (alice_item, bharat_item):
        detail = await client.get(f"/api/v1/products/{item['id']}")
        assert detail.json()["product"]["status"] == "available"

    second_cancel = await client.post(
        f"/api/v1/exchanges/{exchange['id']}/cancel", headers=bharat["headers"]
    )
    assert second_cancel.status_code == 409


async def test_review_requires_completed_exchange(
    client, user_factory, product_factory
):
    alice = await user_factory("review-a")
    bharat = await user_factory("review-b")
    alice_item = await product_factory(alice)
    bharat_item = await product_factory(bharat)
    request = (await _request(client, alice, alice_item, bharat_item)).json()
    exchange = (
        await client.post(
            f"/api/v1/exchange-requests/{request['id']}/accept",
            headers=bharat["headers"],
        )
    ).json()
    early = await client.post(
        f"/api/v1/exchanges/{exchange['id']}/reviews",
        headers=alice["headers"],
        json={"rating": 5},
    )
    assert early.status_code == 400

    stranger = await user_factory("review-c")
    stranger_attempt = await client.post(
        f"/api/v1/exchanges/{exchange['id']}/reviews",
        headers=stranger["headers"],
        json={"rating": 5},
    )
    assert stranger_attempt.status_code == 404


async def test_stale_requests_expire(client, user_factory, product_factory):
    alice = await user_factory("expire-a")
    bharat = await user_factory("expire-b")
    alice_item = await product_factory(alice)
    bharat_item = await product_factory(bharat)
    request = (await _request(client, alice, alice_item, bharat_item)).json()

    async with AsyncSessionLocal() as session:
        row = await session.scalar(
            select(ExchangeRequest).where(ExchangeRequest.id == request["id"])
        )
        row.expires_at = utcnow() - timedelta(hours=1)
        await session.commit()

    outgoing = await client.get(
        "/api/v1/exchange-requests/outgoing", headers=alice["headers"]
    )
    statuses = [item["status"] for item in outgoing.json()["items"]]
    assert statuses == ["expired"]
