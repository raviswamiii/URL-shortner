from pathlib import Path
from urllib.parse import urlsplit

from pydantic import Field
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
    # Branded domains (ADR-018): the CNAME target shown to customers. Set at deployment
    # (Phase 11); unset, it is the short link host.
    branded_domain_target: str | None = None
    domain_verify_rate_limit_per_minute: int = 10
    domain_check_rate_limit_per_minute: int = 120
    # API keys (ADR-020): requests per key, and failed key attempts per IP.
    api_key_rate_limit_per_minute: int = 60
    api_key_failure_rate_limit_per_minute: int = 30
    # Clicks older than this are deleted by `python -m app.cli purge-old-clicks`, run daily.
    # 730 days matches the analytics range and the privacy page ("up to 2 years").
    click_retention_days: int = Field(default=730, ge=1)
    # Separate, disposable database for the PostgreSQL integration tests (never the dev database).
    test_database_url: str | None = None

    @property
    def normalized_short_base_url(self) -> str:
        return self.short_base_url.rstrip("/")

    @property
    def normalized_frontend_url(self) -> str:
        return self.frontend_url.rstrip("/")

    @property
    def default_hosts(self) -> frozenset[str]:
        """Hosts that serve default-domain links: the app's own hosts and local addresses.

        A request on any other host is answered only if that host is a verified branded domain.
        """
        hosts = {"localhost", "127.0.0.1", "::1"}
        for url in (self.short_base_url, self.frontend_url):
            hostname = urlsplit(url).hostname
            if hostname:
                hosts.add(hostname.lower().rstrip("."))
        return frozenset(hosts)

    @property
    def normalized_branded_domain_target(self) -> str:
        target = self.branded_domain_target or urlsplit(self.short_base_url).hostname
        return (target or "localhost").strip().lower().rstrip(".")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
