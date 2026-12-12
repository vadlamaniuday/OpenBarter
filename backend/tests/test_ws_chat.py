import asyncio

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app
from tests.conftest import create_admin_directly


def _bootstrap() -> tuple[TestClient, dict, dict, dict, str]:
    client = TestClient(app)
    admin = asyncio.run(create_admin_directly())
    login = client.post("/api/v1/auth/login", json=admin)
    assert login.status_code == 200, login.text
    admin_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    category = client.post(
        "/api/v1/admin/categories",
        headers=admin_headers,
        json={"name": "WebSocket Goods", "icon": "package"},
    )
    assert category.status_code == 201, category.text
    category_id = category.json()["id"]

    def register(name: str) -> dict:
        response = client.post(
            "/api/v1/auth/register",
            json={
                "email": f"{name}@example.com",
                "password": "Passw0rd!",
                "full_name": f"{name.title()} Socket",
                "city": "Bengaluru",
                "locality": "Indiranagar",
            },
        )
        assert response.status_code == 201, response.text
        data = response.json()
        return {
            "id": data["user"]["id"],
            "token": data["access_token"],
            "headers": {"Authorization": f"Bearer {data['access_token']}"},
        }

    alice = register("alice-ws")
    bharat = register("bharat-ws")
    stranger = register("stranger-ws")

    def create_product(user: dict, title: str) -> dict:
        response = client.post(
            "/api/v1/products",
            headers=user["headers"],
            json={
                "title": title,
                "description": "An item used to test real-time messaging.",
                "category_id": category_id,
                "condition": "good",
                "city": "Bengaluru",
                "locality": "Indiranagar",
                "looking_for": "Something useful",
            },
        )
        assert response.status_code == 201, response.text
        return response.json()

    alice_item = create_product(alice, "Alice WS item")
    bharat_item = create_product(bharat, "Bharat WS item")
    exchange_request = client.post(
        "/api/v1/exchange-requests",
        headers=alice["headers"],
        json={
            "requested_product_id": bharat_item["id"],
            "offered_product_id": alice_item["id"],
        },
    )
    assert exchange_request.status_code == 201, exchange_request.text
    conversation_id = exchange_request.json()["conversation_id"]
    return client, alice, bharat, stranger, conversation_id


def test_websocket_requires_authentication_and_membership():
    client, _alice, _bharat, stranger, conversation_id = _bootstrap()

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/ws/chat/{conversation_id}?token=invalid"):
            pass

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(
            f"/ws/chat/{conversation_id}?token={stranger['token']}"
        ):
            pass


def test_websocket_delivery_typing_read_receipts_and_persistence():
    client, alice, bharat, _stranger, conversation_id = _bootstrap()

    with client.websocket_connect(
        f"/ws/chat/{conversation_id}?token={alice['token']}"
    ) as alice_socket:
        with client.websocket_connect(
            f"/ws/chat/{conversation_id}?token={bharat['token']}"
        ) as bharat_socket:
            presence = alice_socket.receive_json()
            assert presence["type"] == "user_online"
            assert presence["user_id"] == bharat["id"]

            alice_socket.send_json(
                {"type": "message", "content": "Hello over WebSocket"}
            )
            alice_echo = alice_socket.receive_json()
            bharat_received = bharat_socket.receive_json()
            assert alice_echo["type"] == "message"
            assert alice_echo["message"]["content"] == "Hello over WebSocket"
            assert bharat_received["type"] == "message"
            assert bharat_received["message"]["sender_id"] == alice["id"]

            alice_socket.send_json({"type": "typing_start"})
            typing = bharat_socket.receive_json()
            assert typing["type"] == "typing_start"
            assert typing["user_id"] == alice["id"]

            bharat_socket.send_json({"type": "typing_stop"})
            typing_stop = alice_socket.receive_json()
            assert typing_stop["type"] == "typing_stop"

            bharat_socket.send_json({"type": "message", "content": "Reply here"})
            alice_message = alice_socket.receive_json()
            bharat_echo = bharat_socket.receive_json()
            assert alice_message["message"]["content"] == "Reply here"
            assert bharat_echo["message"]["content"] == "Reply here"

            bharat_socket.send_json({"type": "message_read"})
            read_event = alice_socket.receive_json()
            assert read_event["type"] == "message_read"
            assert read_event["user_id"] == bharat["id"]

    history = client.get(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=bharat["headers"],
    )
    assert history.status_code == 200
    contents = [item["content"] for item in history.json()["items"]]
    assert contents == ["Hello over WebSocket", "Reply here"]

    # Reconnection keeps the conversation history available.
    with client.websocket_connect(
        f"/ws/chat/{conversation_id}?token={bharat['token']}"
    ) as reconnected:
        reconnected.send_json({"type": "message", "content": "After reconnect"})
        echo = reconnected.receive_json()
        assert echo["message"]["content"] == "After reconnect"

    history = client.get(
        f"/api/v1/conversations/{conversation_id}/messages",
        headers=alice["headers"],
    )
    contents = [item["content"] for item in history.json()["items"]]
    assert contents[-1] == "After reconnect"


def test_websocket_rejects_invalid_event():
    client, alice, _bharat, _stranger, conversation_id = _bootstrap()
    with client.websocket_connect(
        f"/ws/chat/{conversation_id}?token={alice['token']}"
    ) as socket:
        socket.send_text("not json")
        error = socket.receive_json()
        assert error["type"] == "error"
        assert error["code"] == "invalid_json"

        socket.send_json({"type": "message", "content": ""})
        error = socket.receive_json()
        assert error["type"] == "error"
        assert error["code"] == "invalid_message"
