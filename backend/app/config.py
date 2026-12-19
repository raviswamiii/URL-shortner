import ipaddress
from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from cryptography.fernet import Fernet
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent

IPNetwork = ipaddress.IPv4Network | ipaddress.IPv6Network


@lru_cache(maxsize=8)
def parse_trusted_proxies(value: str) -> tuple[IPNetwork, ...]:
    """The networks in TRUSTED_PROXY_IPS (comma-separated IPs or CIDR ranges).

    Strict on purpose, so a typo stops the app from starting instead of silently trusting the
    wrong machines: every entry must be a valid address or range without host bits set, and a
    range that covers every address (such as 0.0.0.0/0) is refused.
    """
    networks: list[IPNetwork] = []
    for entry in (part.strip() for part in value.split(",")):
        if not entry:
            continue
        try:
            network = ipaddress.ip_network(entry, strict=True)
        except ValueError as exc:
            raise ValueError(
                f"TRUSTED_PROXY_IPS: {entry!r} is not a valid IP address or range."
            ) from exc
        if network.prefixlen == 0:
            raise ValueError(f"TRUSTED_PROXY_IPS: {entry!r} would trust every address.")
        networks.append(network)
    return tuple(networks)


def parse_fernet_keys(value: str, name: str, allow_empty: bool = False) -> tuple[Fernet, ...]:
    """Comma-separated Fernet keys. A malformed key stops the app; the message never shows it."""
    keys: list[Fernet] = []
    for entry in (part.strip() for part in value.split(",")):
        if not entry:
            continue
        try:
            keys.append(Fernet(entry))
        except (ValueError, TypeError):
            raise ValueError(
                f"{name}: not a valid key. Make one with `python -m app.cli generate-totp-key`."
            ) from None
    if not keys and not allow_empty:
        raise ValueError(
            f"{name} is required. Make one with `python -m app.cli generate-totp-key`."
        )
    return tuple(keys)


class Settings(BaseSettings):
    """Runtime configuration loaded from backend/.env and environment variables."""

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str
    # Connection pool, per worker process (Phase 10). Pre-ping is off: with asyncpg it costs three
    # round trips per checkout. Connections are recycled instead, and after a database restart
    # SQLAlchemy discards the whole pool on the first failed query (that request answers 503).
    db_pool_size: int = Field(default=5, ge=1)
    db_max_overflow: int = Field(default=10, ge=0)
    db_pool_timeout_seconds: float = Field(default=10, gt=0)
    db_pool_recycle_seconds: int = Field(default=1800, ge=60)
    db_pool_pre_ping: bool = False
    # Longest a single SQL statement may run, in milliseconds (0 turns the limit off).
    db_statement_timeout_ms: int = Field(default=10_000, ge=0)
    jwt_secret_key: str
    access_token_expire_minutes: int = 60
    cookie_secure: bool = False
    anon_rate_limit_per_minute: int = 10
    auth_rate_limit_per_minute: int = 10
    contact_rate_limit_per_hour: int = 5
    # Phase 10 (ADR-023). Only failed logins count toward the two login limits; the account-wide
    # one is skipped for browsers that signed in to the account before (device cookie).
    login_failures_per_account_ip_per_15_min: int = 10
    login_failures_per_account_per_15_min: int = 50
    links_per_account_per_hour: int = 100
    anon_links_per_ip_per_day: int = 50
    short_base_url: str = "http://localhost:8000"
    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    # The admin panel's origins (each must also be in CORS_ORIGINS). Admin writes are accepted only
    # from these, so a script running on the customer site can't act for a signed-in admin.
    admin_origins: str = "http://localhost:3001,http://127.0.0.1:3001"
    enable_api_docs: bool = True
    # Application logs (app/logging_config.py): JSON lines by default, "text" to read them locally.
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    log_format: Literal["json", "text"] = "json"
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
    # Reverse proxies whose X-Forwarded-For header is believed (Phase 10): comma-separated IPs or
    # ranges. Empty (the default): the header is ignored and the direct peer is the visitor.
    # This is the only setting for it; `python -m app.serve` turns Uvicorn's own handling off.
    trusted_proxy_ips: str = ""
    # Admin two-factor authentication (ADR-023), switched off by default (owner decision,
    # 2026-12-19): admins then sign in with their password only and the 2FA endpoints answer 404.
    # When on, the key encrypts the authenticator secrets (Fernet); `python -m app.cli
    # generate-totp-key` makes one. A malformed key stops everything here; with 2FA on, a missing
    # one stops the API at startup (`main.create_app`), so the key command still runs. Old keys
    # (comma-separated) are only used to decrypt, during a rotation.
    admin_two_factor_enabled: bool = False
    totp_encryption_key: str = ""
    totp_encryption_old_keys: str = ""
    two_factor_failures_per_session_per_15_min: int = Field(default=5, ge=1)
    two_factor_failures_per_account_per_15_min: int = Field(default=20, ge=1)

    @field_validator("trusted_proxy_ips")
    @classmethod
    def _check_trusted_proxy_ips(cls, value: str) -> str:
        parse_trusted_proxies(value)
        return value

    @field_validator("totp_encryption_key")
    @classmethod
    def _check_totp_key(cls, value: str) -> str:
        if len(parse_fernet_keys(value, "TOTP_ENCRYPTION_KEY", allow_empty=True)) > 1:
            raise ValueError("TOTP_ENCRYPTION_KEY: one key only; old ones go in the _OLD_ setting.")
        return value

    @field_validator("totp_encryption_old_keys")
    @classmethod
    def _check_old_totp_keys(cls, value: str) -> str:
        parse_fernet_keys(value, "TOTP_ENCRYPTION_OLD_KEYS", allow_empty=True)
        return value

    @property
    def totp_keys(self) -> tuple[Fernet, ...]:
        """The current key first, then the old ones (for decrypting during a rotation).

        Raises ValueError when TOTP_ENCRYPTION_KEY is unset, so 2FA fails closed.
        """
        return parse_fernet_keys(self.totp_encryption_key, "TOTP_ENCRYPTION_KEY") + (
            parse_fernet_keys(self.totp_encryption_old_keys, "TOTP_ENCRYPTION_OLD_KEYS", True)
        )

    @property
    def trusted_proxy_networks(self) -> tuple[IPNetwork, ...]:
        return parse_trusted_proxies(self.trusted_proxy_ips)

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

    @property
    def admin_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.admin_origins.split(",") if origin.strip()]


# The required values (DATABASE_URL, JWT_SECRET_KEY) come from the environment or backend/.env,
# which mypy can't see.
settings = Settings()  # type: ignore[call-arg]
