from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

APP_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """All runtime configuration comes from environment variables (or a local .env file)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "TaskFlow API"
    environment: Literal["development", "test", "production"] = "development"
    log_level: str = "INFO"
    log_json: bool = False

    database_url: str = "postgresql+psycopg://taskflow:taskflow@localhost:5432/taskflow"

    jwt_secret: str = Field(default="change-me-in-production-use-32-plus-chars", min_length=32)
    jwt_algorithm: str = "HS256"
    access_token_ttl_minutes: int = 15
    refresh_token_ttl_days: int = 7

    # Refresh tokens travel in an httpOnly cookie scoped to the auth routes.
    refresh_cookie_name: str = "taskflow_refresh"
    cookie_secure: bool = False

    # Comma-separated in the environment: "http://a.com,http://b.com"
    cors_origins: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://localhost:3000",
    ]

    policy_file: Path = APP_DIR / "authz" / "policies.yaml"

    # Set when one container serves both the built frontend and the API (the
    # hosted demo). Docker Compose leaves it unset and nginx serves the SPA.
    static_dir: Path | None = None

    @field_validator("database_url", mode="before")
    @classmethod
    def use_psycopg_driver(cls, value: object) -> object:
        # Hosting providers hand out postgres:// or postgresql:// URLs, which
        # SQLAlchemy would map to psycopg2; this app ships psycopg 3.
        if isinstance(value, str):
            for prefix in ("postgres://", "postgresql://"):
                if value.startswith(prefix):
                    return "postgresql+psycopg://" + value[len(prefix) :]
        return value

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
