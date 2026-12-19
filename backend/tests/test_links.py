from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import cast

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import Link
from app.shortener import (
    BASE62_ALPHABET,
    MAX_TAGS_PER_LINK,
    MAX_URL_LENGTH,
    RESERVED_CODES,
    SHORT_CODE_LENGTH,
    ShortCodeGenerationError,
    create_short_link,
    generate_short_code,
    normalize_tags,
    validate_alias,
    validate_destination_url,
)
from main import create_app
from tests.conftest import use_memory_rate_limits


class InMemoryAsyncSession:
    """Minimal async session stub for isolated API and collision-retry tests."""

    def __init__(self, *, fail_health: bool = False, fail_commits: int = 0) -> None:
        self.fail_health = fail_health
        self.fail_commits = fail_commits
        self.links: dict[str, Link] = {}
        self._pending: list[Link] = []
        self._next_id = 1
        self.commit_attempts = 0
        self.rollback_calls = 0

    def add(self, obj: Link) -> None:
        self._pending.append(obj)

    async def execute(self, statement):
        if self.fail_health:
            raise OperationalError("SELECT 1", {}, Exception("connection refused"))

        sql_text = str(statement)
        if "SELECT 1" in sql_text:
            return _ScalarResult(1)

        # Look up by short_code from compiled bound parameters.
        params = statement.compile().params
        short_code = next(iter(params.values()), None)
        link = self.links.get(short_code)
        if "JOIN users" in sql_text:
            # The redirect loads (link, owner); links here are anonymous.
            return _ScalarResult((link, None) if link else None)
        return _ScalarResult(link)

    async def scalar(self, statement):
        # The destination checks (app/abuse.py): these fakes have no blocked or branded domains.
        sql_text = str(statement)
        if "FROM blocked_domains" in sql_text or "FROM domains" in sql_text:
            return None
        raise NotImplementedError(sql_text)

    async def commit(self) -> None:
        self.commit_attempts += 1
        if self.fail_commits > 0:
            self.fail_commits -= 1
            raise IntegrityError("INSERT", {}, Exception("duplicate key"))

        for link in self._pending:
            if link.short_code in self.links:
                raise IntegrityError("INSERT", {}, Exception("duplicate key"))
            link.id = self._next_id
            link.created_at = datetime.now(UTC)
            self._next_id += 1
            self.links[link.short_code] = link
        self._pending.clear()

    async def rollback(self) -> None:
        self.rollback_calls += 1
        self._pending.clear()

    async def refresh(self, _obj: Link) -> None:
        return None


class _ScalarResult:
    def __init__(self, value) -> None:
        self._value = value

    def scalar_one_or_none(self):
        return self._value

    def one_or_none(self):
        return self._value


async def _make_client(session: InMemoryAsyncSession) -> AsyncIterator[AsyncClient]:
    app = create_app()

    async def override_get_db() -> AsyncIterator[InMemoryAsyncSession]:
        yield session

    app.dependency_overrides[get_db] = override_get_db
    use_memory_rate_limits(app)
    # Redirects answer on the app's own hosts only (ADR-018), so the client uses one of them.
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://localhost:8000"
    ) as client:
        yield client


def test_validate_destination_url_accepts_valid_http_and_https() -> None:
    assert validate_destination_url("  https://example.com/path?a=1  ") == (
        "https://example.com/path?a=1"
    )
    assert validate_destination_url("http://sub.example.org") == "http://sub.example.org"


@pytest.mark.parametrize(
    "bad_url",
    [
        "",
        "   ",
        "example.com/no-scheme",
        "javascript:alert(1)",
        "ftp://example.com/file",
        "https://localhost/test",
        "https://user:pass@example.com/secret",
        "https://example.com/has space",
        "https://127.0.0.1:8000/abc",
        "https://example.com/" + ("a" * MAX_URL_LENGTH),
    ],
)
def test_validate_destination_url_rejects_invalid_inputs(bad_url: str) -> None:
    with pytest.raises(ValueError):
        validate_destination_url(bad_url, short_base_url="https://127.0.0.1:8000")


@pytest.mark.parametrize(
    "self_link",
    [
        "https://shrto9.com/abc",
        "https://SHRTO9.COM/abc",
        "https://shrto9.com:443/abc",
        "http://shrto9.com:8080/abc",
        "https://www.shrto9.com/abc",
    ],
)
def test_validate_destination_url_rejects_links_back_to_the_short_domain(self_link: str) -> None:
    with pytest.raises(ValueError, match="this service"):
        validate_destination_url(self_link, short_base_url="https://shrto9.com")


def test_validate_destination_url_allows_other_subdomains_of_the_short_domain() -> None:
    assert (
        validate_destination_url(
            "https://blog.shrto9.com/post", short_base_url="https://shrto9.com"
        )
        == "https://blog.shrto9.com/post"
    )


@pytest.mark.parametrize("alias", ["abc", "Spring-Sale_2026", "a1b", "x" * 50])
def test_validate_alias_accepts_valid_aliases(alias: str) -> None:
    assert validate_alias(f"  {alias} ") == alias


@pytest.mark.parametrize(
    "alias",
    ["ab", "x" * 51, "has space", "-lead", "trail_", "emoji😀x", "dots.not.ok", "DOCS", "admin"],
)
def test_validate_alias_rejects_invalid_or_reserved_aliases(alias: str) -> None:
    with pytest.raises(ValueError):
        validate_alias(alias)


def test_normalize_tags_trims_lowercases_and_deduplicates() -> None:
    assert normalize_tags(["  Q2   Launch ", "q2 launch", "", "Docs"]) == ["q2 launch", "docs"]


@pytest.mark.parametrize(
    "tags",
    [["x" * 33], ["bad!tag"], [f"t{i}" for i in range(MAX_TAGS_PER_LINK + 1)]],
)
def test_normalize_tags_rejects_invalid_tags(tags: list[str]) -> None:
    with pytest.raises(ValueError):
        normalize_tags(tags)


def test_generate_short_code_format_and_reserved_words() -> None:
    for _ in range(25):
        code = generate_short_code()
        assert len(code) == SHORT_CODE_LENGTH
        assert all(ch in BASE62_ALPHABET for ch in code)
        assert code.lower() not in RESERVED_CODES


async def test_create_short_link_retries_on_collision() -> None:
    session = InMemoryAsyncSession(fail_commits=2)
    codes = iter(["dup0001", "dup0002", "uniq003"])

    link = await create_short_link(
        cast(AsyncSession, session),
        "https://example.com/target",
        code_generator=lambda: next(codes),
    )

    assert link.short_code == "uniq003"
    assert session.commit_attempts == 3
    assert session.rollback_calls == 2


async def test_create_short_link_raises_after_max_collisions() -> None:
    session = InMemoryAsyncSession(fail_commits=10)

    with pytest.raises(ShortCodeGenerationError):
        await create_short_link(
            cast(AsyncSession, session), "https://example.com/target", code_generator=lambda: "dup"
        )


async def test_health_endpoint_ok_and_failure() -> None:
    async for client in _make_client(InMemoryAsyncSession()):
        response = await client.get("/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok", "database": "connected"}

    async for client in _make_client(InMemoryAsyncSession(fail_health=True)):
        response = await client.get("/health")
        assert response.status_code == 503


async def test_create_link_and_redirect_flow() -> None:
    session = InMemoryAsyncSession()
    async for client in _make_client(session):
        create_res = await client.post(
            "/api/v1/links",
            json={"url": "https://example.com/spring-sale?utm=test"},
        )
        assert create_res.status_code == 201
        body = create_res.json()
        assert body["url"] == "https://example.com/spring-sale?utm=test"
        assert len(body["short_code"]) == SHORT_CODE_LENGTH
        assert body["short_url"].endswith("/" + body["short_code"])

        redirect_res = await client.get(f"/{body['short_code']}", follow_redirects=False)
        assert redirect_res.status_code == 302
        assert redirect_res.headers["location"] == "https://example.com/spring-sale?utm=test"

        missing_res = await client.get("/missing99", follow_redirects=False)
        assert missing_res.status_code == 404
        assert missing_res.json()["detail"] == "Short link not found."


async def test_create_link_rejects_invalid_url() -> None:
    session = InMemoryAsyncSession()
    async for client in _make_client(session):
        response = await client.post("/api/v1/links", json={"url": "not-a-valid-url"})
        assert response.status_code == 422


async def test_unknown_short_link_shows_html_page_to_browsers() -> None:
    async for client in _make_client(InMemoryAsyncSession()):
        response = await client.get(
            "/missing99",
            headers={"Accept": "text/html,application/xhtml+xml,*/*;q=0.8"},
            follow_redirects=False,
        )
        assert response.status_code == 404
        assert response.headers["content-type"].startswith("text/html")
        assert "This short link doesn't exist" in response.text
        assert f'href="{settings.normalized_frontend_url}"' in response.text


async def test_responses_carry_security_headers() -> None:
    async for client in _make_client(InMemoryAsyncSession()):
        response = await client.get("/health")
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["x-frame-options"] == "DENY"
        assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"
        assert "default-src 'none'" in response.headers["content-security-policy"]


async def test_api_docs_can_be_disabled(monkeypatch) -> None:
    monkeypatch.setattr(settings, "enable_api_docs", False)
    async for client in _make_client(InMemoryAsyncSession()):
        for path in ("/docs", "/redoc", "/openapi.json"):
            assert (await client.get(path)).status_code == 404
