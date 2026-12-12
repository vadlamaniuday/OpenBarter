import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.common.exceptions import register_exception_handlers
from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.core.rate_limit import rate_limiter
from app.modules.auth.router import router as auth_router
from app.modules.categories.router import admin_router as admin_categories_router
from app.modules.categories.router import router as categories_router
from app.modules.chat.router import router as chat_router
from app.modules.chat.websocket import router as chat_ws_router
from app.modules.exchanges.router import (
    dashboard_router,
    exchanges_router,
    requests_router,
)
from app.modules.exchanges.service import expire_stale_requests
from app.modules.moderation.router import admin_router as admin_router
from app.modules.moderation.router import router as reports_router
from app.modules.notifications.router import router as notifications_router
from app.modules.products.router import router as products_router
from app.modules.reviews.router import router as reviews_router
from app.modules.users.router import router as users_router

logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("openbarter")


async def _expiry_loop() -> None:
    while True:
        try:
            await asyncio.sleep(900)
            async with AsyncSessionLocal() as session:
                expired = await expire_stale_requests(session)
                await session.commit()
                if expired:
                    logger.info("Expired %s stale exchange requests", expired)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("Exchange request expiry task failed")


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("Starting %s (%s)", settings.app_name, settings.environment)
    task = asyncio.create_task(_expiry_loop())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        await engine.dispose()
        logger.info("OpenBarter stopped")


app = FastAPI(
    title="OpenBarter API",
    version="1.0.0",
    description=(
        "Hyperlocal peer-to-peer barter marketplace API. "
        "Products are exchanged directly for other products — no money involved."
    ),
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

register_exception_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):  # type: ignore[no-untyped-def]
    if settings.environment != "test" and request.url.path.startswith(
        settings.api_v1_prefix
    ):
        ip = request.client.host if request.client else "unknown"
        if not await rate_limiter.allow(
            f"http:{ip}", settings.http_rate_limit_per_minute, 60
        ):
            return JSONResponse(
                status_code=429,
                content={
                    "error": {
                        "code": "rate_limited",
                        "message": "Too many requests. Please slow down.",
                    }
                },
            )
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
    return response


api = APIRouter(prefix=settings.api_v1_prefix)
api.include_router(auth_router)
api.include_router(users_router)
api.include_router(categories_router)
api.include_router(admin_categories_router)
api.include_router(products_router)
api.include_router(requests_router)
api.include_router(exchanges_router)
api.include_router(dashboard_router)
api.include_router(chat_router)
api.include_router(notifications_router)
api.include_router(reviews_router)
api.include_router(reports_router)
api.include_router(admin_router)

app.include_router(api)
app.include_router(chat_ws_router)


@app.get("/health", tags=["Health"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": settings.app_name}


@app.get("/health/ready", tags=["Health"])
async def readiness() -> JSONResponse:
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        return JSONResponse({"status": "ready", "database": "ok"})
    except Exception:  # noqa: BLE001
        logger.exception("Readiness check failed")
        return JSONResponse({"status": "unavailable", "database": "error"}, status_code=503)


if settings.storage_backend == "local":
    media_path = Path(settings.media_root).resolve()
    media_path.mkdir(parents=True, exist_ok=True)
    app.mount(settings.media_url, StaticFiles(directory=media_path), name="media")
