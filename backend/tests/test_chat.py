from app.core.config import settings


async def _start_conversation(client, alice, bharat, product_factory):
    alice_item = await product_factory(alice, title="Chat item A")
    bharat_item = await product_factory(bharat, title="Chat item B")
    response = await client.post(
        "/api/v1/exchange-requests",
        headers=alice["headers"],
        json={
            "requested_product_id": bharat_item["id"],
            "offered_product_id": alice_item["id"],
            "message": "Hello!",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


async def test_conversation_membership_and_messaging(
    client, user_factory, product_factory
):
    alice = await user_factory("chat-alice")
    bharat = await user_factory("chat-bharat")
    stranger = await user_factory("chat-stranger")
    request = await _start_conversation(client, alice, bharat, product_factory)
    conversation_id = request["conversation_id"]

    forbidden = await client.get(
        f"/api/v1/conversations/{conversation_id}", headers=stranger["headers"]
    )
    assert forbidden.status_code == 404
    forbidden_messages = await client.get(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=stranger["headers"],
    )
    assert forbidden_messages.status_code == 404
    forbidden_send = await client.post(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=stranger["headers"],
        json={"content": "I should not be here"},
    )
    assert forbidden_send.status_code == 404

    sent = await client.post(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=alice["headers"],
        json={"content": "Can we meet near the metro station?"},
    )
    assert sent.status_code == 201, sent.text
    assert sent.json()["sender_id"] == alice["id"]

    history = await client.get(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=bharat["headers"],
    )
    assert history.status_code == 200
    assert history.json()["total"] == 1
    assert history.json()["items"][0]["content"] == "Can we meet near the metro station?"

    unread = await client.get(
        "/api/v1/conversations/unread-count", headers=bharat["headers"]
    )
    assert unread.json()["unread_count"] == 1

    listing = await client.get("/api/v1/conversations", headers=bharat["headers"])
    assert listing.json()["total"] == 1
    conversation = listing.json()["items"][0]
    assert conversation["unread_count"] == 1
    assert conversation["other_user"]["id"] == alice["id"]
    assert conversation["last_message"]["content"].startswith("Can we meet")
    assert conversation["request_status"] == "pending"

    read = await client.post(
        f"/api/v1/conversations/{conversation_id}/read", headers=bharat["headers"]
    )
    assert read.status_code == 200
    assert read.json()["unread_count"] == 0

    unread = await client.get(
        "/api/v1/conversations/unread-count", headers=bharat["headers"]
    )
    assert unread.json()["unread_count"] == 0

    # The recipient got an in-app notification for the message.
    notifications = await client.get(
        "/api/v1/notifications", headers=bharat["headers"]
    )
    chat_notifications = [
        item
        for item in notifications.json()["items"]
        if item["type"] == "new_chat_message"
    ]
    assert len(chat_notifications) == 1

    empty = await client.post(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=alice["headers"],
        json={"content": "   "},
    )
    assert empty.status_code == 422


async def test_message_pagination_and_rate_limit(
    client, user_factory, product_factory, monkeypatch
):
    alice = await user_factory("page-alice")
    bharat = await user_factory("page-bharat")
    request = await _start_conversation(client, alice, bharat, product_factory)
    conversation_id = request["conversation_id"]

    for index in range(12):
        response = await client.post(
            f"/api/v1/conversations/{conversation_id}/messages",
            headers=alice["headers"],
            json={"content": f"Message {index + 1}"},
        )
        assert response.status_code == 201, response.text

    page_one = await client.get(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=alice["headers"],
        params={"page": 1, "page_size": 10},
    )
    body = page_one.json()
    assert body["total"] == 12
    assert body["pages"] == 2
    assert len(body["items"]) == 10
    assert body["items"][-1]["content"] == "Message 12"

    page_two = await client.get(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=alice["headers"],
        params={"page": 2, "page_size": 10},
    )
    assert len(page_two.json()["items"]) == 2
    assert page_two.json()["items"][0]["content"] == "Message 1"

    monkeypatch.setattr(settings, "chat_rate_limit_per_minute", 1)
    limited = await client.post(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=alice["headers"],
        json={"content": "One too many"},
    )
    assert limited.status_code == 429
