import json
import logging
from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import authenticate_websocket
from app.common.exceptions import AppError
from app.core.database import AsyncSessionLocal
from app.core.rate_limit import rate_limiter
from app.core.websocket_manager import manager
from app.modules.chat import service
from app.modules.chat.schemas import MessageCreate
from app.modules.users.models import User

logger = logging.getLogger("openbarter.chat")
router = APIRouter(tags=["Chat · WebSocket"])


async def _send_ws_error(websocket: WebSocket, code: str, message: str) -> None:
    try:
        await websocket.send_json({"type": "error", "code": code, "message": message})
    except Exception:  # noqa: BLE001
        pass


async def _get_user(db: AsyncSession, user_id: UUID) -> User | None:
    user = await db.get(User, user_id)
    if user is None or not user.is_active:
        return None
    return user


@router.websocket("/ws/chat/{conversation_id}")
async def chat_websocket(websocket: WebSocket, conversation_id: UUID) -> None:
    async with AsyncSessionLocal() as db:
        user = await authenticate_websocket(websocket, db)
        if user is None:
            await websocket.close(code=4401)
            return
        conversation = await service.get_conversation_for_ws(db, conversation_id, user.id)
        if conversation is None:
            await websocket.close(code=4403)
            return
        user_id = user.id
        user_name = user.full_name

    await manager.connect_conversation(conversation_id, user_id, websocket)
    try:
        while True:
            raw = await websocket.receive_text()
            if not await rate_limiter.allow(f"ws:{user_id}", 180, 60):
                await _send_ws_error(websocket, "rate_limited", "Too many events")
                continue
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await _send_ws_error(websocket, "invalid_json", "Expected a JSON object")
                continue
            if not isinstance(data, dict):
                await _send_ws_error(websocket, "invalid_payload", "Expected a JSON object")
                continue

            event_type = data.get("type")
            if event_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            if event_type in {"typing_start", "typing_stop"}:
                await manager.broadcast_conversation(
                    conversation_id,
                    {
                        "type": event_type,
                        "conversation_id": str(conversation_id),
                        "user_id": str(user_id),
                        "user_name": user_name,
                    },
                    exclude_user_id=user_id,
                )
                continue

            async with AsyncSessionLocal() as db:
                current_user = await _get_user(db, user_id)
                if current_user is None:
                    await websocket.close(code=4403)
                    return

                if event_type == "message":
                    try:
                        payload = MessageCreate(content=data.get("content", ""))
                    except Exception:  # noqa: BLE001 - pydantic validation
                        await _send_ws_error(
                            websocket,
                            "invalid_message",
                            "Message must be between 1 and 2000 characters",
                        )
                        continue
                    try:
                        await service.send_message(
                            db, conversation_id, current_user, payload.content
                        )
                        await db.commit()
                    except AppError as exc:
                        await db.rollback()
                        await _send_ws_error(websocket, exc.code, exc.message)
                    except Exception:  # noqa: BLE001
                        await db.rollback()
                        logger.exception("Failed to persist chat message")
                        await _send_ws_error(
                            websocket, "server_error", "Message could not be sent"
                        )
                    continue

                if event_type == "message_read":
                    try:
                        await service.mark_read(db, conversation_id, user_id)
                        await db.commit()
                    except Exception:  # noqa: BLE001
                        await db.rollback()
                        logger.exception("Failed to update read receipt")
                    continue

                await _send_ws_error(
                    websocket, "unknown_event", f"Unsupported event type: {event_type}"
                )
    except WebSocketDisconnect:
        pass
    except Exception:  # noqa: BLE001
        logger.exception("Chat WebSocket crashed")
        try:
            await websocket.close(code=1011)
        except Exception:  # noqa: BLE001
            pass
    finally:
        await manager.disconnect_conversation(conversation_id, user_id, websocket)


@router.websocket("/ws/notifications")
async def notifications_websocket(websocket: WebSocket) -> None:
    async with AsyncSessionLocal() as db:
        user = await authenticate_websocket(websocket, db)
        if user is None:
            await websocket.close(code=4401)
            return
        user_id = user.id

    await manager.connect_user(user_id, websocket)
    try:
        await websocket.send_json({"type": "connected", "user_id": str(user_id)})
        while True:
            raw = await websocket.receive_text()
            if raw.strip() == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    except Exception:  # noqa: BLE001
        logger.exception("Notification WebSocket crashed")
    finally:
        await manager.disconnect_user(user_id, websocket)
