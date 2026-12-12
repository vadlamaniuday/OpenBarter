from functools import lru_cache
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"), env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "OpenBarter"
    environment: Literal["development", "test", "production"] = "development"
    debug: bool = True
    api_v1_prefix: str = "/api/v1"

    secret_key: str = "change-me-in-production"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30
    email_token_expire_hours: int = 24
    password_reset_expire_hours: int = 2
    jwt_algorithm: str = "HS256"

    database_url: str = (
        "postgresql+asyncpg://openbarter:openbarter@localhost:5432/openbarter"
    )
    database_echo: bool = False

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    frontend_url: str = "http://localhost:5173"
    cookie_secure: bool = False
    cookie_domain: str | None = None
    refresh_cookie_name: str = "openbarter_refresh"

    default_city: str = "Bengaluru"
    default_country: str = "India"
    default_timezone: str = "Asia/Kolkata"

    storage_backend: Literal["local", "s3", "azure"] = "local"
    media_root: str = "media"
    media_url: str = "/media"
    max_upload_size_mb: int = 8
    s3_endpoint_url: str | None = None
    s3_region: str = "ap-south-1"
    s3_bucket: str = "openbarter"
    s3_access_key_id: str | None = None
    s3_secret_access_key: str | None = None
    s3_public_base_url: str | None = None
    azure_storage_connection_string: str | None = None
    azure_storage_container: str = "openbarter"
    azure_storage_public_base_url: str | None = None

    admin_email: str = "admin@openbarter.dev"
    admin_password: str = "Admin@OpenBarter123"
    admin_name: str = "OpenBarter Admin"

    exchange_request_expiry_days: int = 7
    max_images_per_product: int = 5
    max_message_length: int = 2000
    chat_rate_limit_per_minute: int = 60
    http_rate_limit_per_minute: int = 600

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.environment == "production":
            if (
                self.secret_key in {
                    "change-me-in-production",
                    "local-dev-secret-change-me-please-1234567890",
                }
                or "replace-with" in self.secret_key
                or len(self.secret_key) < 32
            ):
                raise ValueError(
                    "SECRET_KEY must be a unique value of at least 32 characters in production"
                )
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
