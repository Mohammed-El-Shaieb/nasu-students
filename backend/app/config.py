from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    """Application settings, loaded from environment variables and .env files."""

    model_config = SettingsConfigDict(
        env_file=(PROJECT_DIR / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    database_url: str = (
        "postgresql+psycopg://classgrades:classgrades@localhost:5432/classgrades"
    )
    environment: str = "development"
    cookie_secure: bool = True
    session_cookie_name: str = "classgrades_session"
    session_idle_minutes: int = 30
    session_absolute_hours: int = 12
    max_upload_mb: int = 5
    registration_code_days: int = Field(default=14, ge=1, le=365)

    # Optional bootstrap admin. Used only when no admin account exists yet.
    admin_username: str | None = None
    admin_password: str | None = None

    frontend_dist: str | None = None

    # Header in which the hosting proxy puts the client's address. Set it only when the
    # proxy overwrites that header, otherwise clients could choose their own address.
    client_ip_header: str | None = None
    # Provided by Railway to every deployment.
    railway_environment_id: str | None = None
    # Set to "1" by Vercel in every build and function.
    vercel: str | None = None

    @field_validator("database_url")
    @classmethod
    def _use_psycopg_driver(cls, value: str) -> str:
        """Accept plain postgres:// or postgresql:// URLs (e.g. from hosting providers)
        and route them through the installed psycopg 3 driver."""
        value = value.strip()
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix) :]
        return value

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production" or bool(self.vercel)

    @property
    def trusted_client_ip_header(self) -> str | None:
        if self.client_ip_header:
            return self.client_ip_header.strip()
        # Railway's edge and Vercel both overwrite X-Real-IP on every public request.
        return "X-Real-IP" if self.railway_environment_id or self.vercel else None

    @property
    def frontend_dist_path(self) -> Path:
        if self.frontend_dist:
            return Path(self.frontend_dist).expanduser().resolve()
        return PROJECT_DIR / "frontend" / "dist"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
