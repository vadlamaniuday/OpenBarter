"""WebSocket connection management.

The in-process manager is sufficient for the single-instance MVP. The
`ConnectionManager` interface is deliberately small so a Redis Pub/Sub backed
implementation can be dropped in for multi-instance deployments.
"""

import asyncio
from abc import ABC, abstractmethod
from collections import defaultdict
from typing import Any
from uuid import UUID

from fastapi import WebSocket


class ConnectionManager(ABC):
    @abstractmethod
    async def connect_conversation(
        self, conversation_id: UUID, user_id: UUID, websocket: WebSocket
    ) -> None: ...

    @abstractmethod
    async def disconnect_conversation(
        self, conversation_id: UUID, user_id: UUID, websocket: WebSocket
    ) -> None: ...

    @abstractmethod
    async def connect_user(self, user_id: UUID, websocket: WebSocket) -> None: ...

    @abstractmethod
    async def disconnect_user(self, user_id: UUID, websocket: WebSocket) -> None: ...

    @abstractmethod
    async def broadcast_conversation(
        self,
        conversation_id: UUID,
        payload: dict[str, Any],
        exclude_user_id: UUID | None = None,
    ) -> None: ...

    @abstractmethod
    async def send_to_user(self, user_id: UUID, payload: dict[str, Any]) -> None: ...

    @abstractmethod
    def is_user_online(self, user_id: UUID) -> bool: ...


class InProcessConnectionManager(ConnectionManager):
    def __init__(self) -> None:
        self._conversations: dict[UUID, dict[UUID, set[WebSocket]]] = defaultdict(
            lambda: defaultdict(set)
        )
        self._users: dict[UUID, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect_conversation(
        self, conversation_id: UUID, user_id: UUID, websocket: WebSocket
    ) -> None:
        await websocket.accept()
        async with self._lock:
            was_offline = not self._conversations[conversation_id].get(user_id)
            self._conversations[conversation_id][user_id].add(websocket)
        if was_offline:
            await self.broadcast_conversation(
                conversation_id,
                {"type": "user_online", "user_id": str(user_id)},
                exclude_user_id=user_id,
            )

    async def disconnect_conversation(
        self, conversation_id: UUID, user_id: UUID, websocket: WebSocket
    ) -> None:
        async with self._lock:
            sockets = self._conversations.get(conversation_id, {}).get(user_id)
            if sockets:
                sockets.discard(websocket)
            now_offline = not sockets
            if now_offline and conversation_id in self._conversations:
                self._conversations[conversation_id].pop(user_id, None)
                if not self._conversations[conversation_id]:
                    self._conversations.pop(conversation_id, None)
        if now_offline:
            await self.broadcast_conversation(
                conversation_id,
                {"type": "user_offline", "user_id": str(user_id)},
                exclude_user_id=user_id,
            )

    async def connect_user(self, user_id: UUID, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._users[user_id].add(websocket)

    async def disconnect_user(self, user_id: UUID, websocket: WebSocket) -> None:
        async with self._lock:
            sockets = self._users.get(user_id)
            if sockets:
                sockets.discard(websocket)
                if not sockets:
                    self._users.pop(user_id, None)

    async def broadcast_conversation(
        self,
        conversation_id: UUID,
        payload: dict[str, Any],
        exclude_user_id: UUID | None = None,
    ) -> None:
        async with self._lock:
            targets = [
                ws
                for uid, sockets in self._conversations.get(conversation_id, {}).items()
                if uid != exclude_user_id
                for ws in sockets
            ]
        await self._safe_send_many(targets, payload)

    async def send_to_user(self, user_id: UUID, payload: dict[str, Any]) -> None:
        async with self._lock:
            targets = list(self._users.get(user_id, set()))
        await self._safe_send_many(targets, payload)

    def is_user_online(self, user_id: UUID) -> bool:
        return bool(self._users.get(user_id))

    def is_online_in_conversation(self, conversation_id: UUID, user_id: UUID) -> bool:
        return bool(self._conversations.get(conversation_id, {}).get(user_id))

    async def _safe_send_many(
        self, sockets: list[WebSocket], payload: dict[str, Any]
    ) -> None:
        dead: list[WebSocket] = []
        for websocket in sockets:
            try:
                await websocket.send_json(payload)
            except Exception:  # noqa: BLE001 - socket may be closing
                dead.append(websocket)
        if dead:
            async with self._lock:
                for websocket in dead:
                    for sockets_for_user in self._conversations.values():
                        for user_sockets in sockets_for_user.values():
                            user_sockets.discard(websocket)
                    for user_sockets in self._users.values():
                        user_sockets.discard(websocket)


manager: ConnectionManager = InProcessConnectionManager()
