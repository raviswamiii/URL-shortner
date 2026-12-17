from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Runtime configuration loaded from backend/.env and environment variables."""

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str
    jwt_secret_key: str
    access_token_expire_minutes: int = 60
    cookie_secure: bool = False
    anon_rate_limit_per_minute: int = 10
    auth_rate_limit_per_minute: int = 10
    contact_rate_limit_per_hour: int = 5
    short_base_url: str = "http://localhost:8000"
    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    enable_api_docs: bool = True
    # Optional MaxMind-format city database (DB-IP Lite City or GeoLite2 City) used for
    # click locations. A relative path is resolved from backend/. Unset: location unknown.
    geoip_database_path: str | None = None
    # Separate, disposable database for the PostgreSQL integration tests (never the dev database).
    test_database_url: str | None = None

    @property
    def normalized_short_base_url(self) -> str:
        return self.short_base_url.rstrip("/")

    @property
    def normalized_frontend_url(self) -> str:
        return self.frontend_url.rstrip("/")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
