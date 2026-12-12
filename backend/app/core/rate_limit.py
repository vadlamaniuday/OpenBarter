import asyncio
import time
from collections import defaultdict, deque


class SlidingWindowRateLimiter:
    """Small in-process rate limiter.

    For the single-instance MVP this is sufficient. A Redis implementation can
    replace it when the API is scaled horizontally.
    """

    def __init__(self) -> None:
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    async def allow(self, key: str, limit: int, window_seconds: int = 60) -> bool:
        now = time.monotonic()
        cutoff = now - window_seconds
        async with self._lock:
            events = self._events[key]
            while events and events[0] < cutoff:
                events.popleft()
            if len(events) >= limit:
                return False
            events.append(now)
            return True

    async def retry_after(self, key: str, window_seconds: int = 60) -> int:
        async with self._lock:
            events = self._events.get(key)
            if not events:
                return 0
            return max(0, int(window_seconds - (time.monotonic() - events[0])))


rate_limiter = SlidingWindowRateLimiter()
