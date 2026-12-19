"""Sessions ended at logout (Phase 10, ADR-023). PostgreSQL integration tests."""

import re
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from httpx import AsyncClient, Response
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app import routes
from app.api_keys.auth import get_optional_link_creator, require_api_reader, require_api_writer
from app.config import settings
from app.models import Link, RevokedSession, User
from app.routes import LOGOUT_INCOMPLETE_MESSAGE
from app.security import (
    ACCESS_COOKIE_NAME,
    CREDENTIAL_CLAIM,
    CSRF_COOKIE_NAME,
    INVALID_SESSION_MESSAGE,
    JWT_ALGORITHM,
    SESSION_EXPIRED_MESSAGE,
    credential_fingerprint,
    get_current_session,
    get_current_user,
    get_optional_current_user,
)
from tests.conftest import ClientFactory, api_routes, dependency_calls, sign_up

CSRF_VALUE = "test-csrf-value"


async def cookie_client(api_client: ClientFactory, token: str) -> AsyncClient:
    """A browser holding a copy of a session cookie (and a CSRF pair, so writes get that far)."""
    client = await api_client()
    client.headers["Cookie"] = f"{ACCESS_COOKIE_NAME}={token}; {CSRF_COOKIE_NAME}={CSRF_VALUE}"
    client.headers["X-CSRF-Token"] = CSRF_VALUE
    return client


def session_token(client: AsyncClient) -> str:
    token = client.cookies.get(ACCESS_COOKIE_NAME)
    assert token
    return token


def clears_cookie(res: Response, name: str) -> bool:
    return any(cookie.startswith(f'{name}=""') for cookie in res.headers.get_list("set-cookie"))


async def revoked_count(session: AsyncSession) -> int:
    return await session.scalar(select(func.count()).select_from(RevokedSession)) or 0


async def test_logout_ends_the_session_for_every_copy_of_the_cookie(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "olga")
    token = session_token(owner)
    copy = await cookie_client(api_client, token)
    assert (await copy.get("/api/v1/auth/me")).status_code == 200

    res = await owner.post("/api/v1/auth/logout")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}

    res = await copy.get("/api/v1/auth/me")
    assert res.status_code == 401
    assert res.json() == {"detail": SESSION_EXPIRED_MESSAGE}
    row = await pg_session.scalar(select(RevokedSession))
    assert row is not None
    expires = jwt.decode(token, options={"verify_signature": False})["exp"]
    assert row.expires_at == datetime.fromtimestamp(expires, UTC)

    # Logging out again with the same token is harmless.
    assert (await copy.post("/api/v1/auth/logout")).status_code == 200
    assert await revoked_count(pg_session) == 1

    # Signing in again starts a new session with its own id; the old copy stays refused.
    res = await owner.post(
        "/api/v1/auth/login", json={"email": "olga@example.com", "password": "password123"}
    )
    assert res.status_code == 200
    assert session_token(owner) != token
    assert (await owner.get("/api/v1/auth/me")).status_code == 200
    assert (await copy.get("/api/v1/auth/me")).status_code == 401


async def test_every_session_endpoint_refuses_an_ended_session(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "sven", role="super_admin", session=pg_session)
    copy = await cookie_client(api_client, session_token(owner))
    assert (await owner.post("/api/v1/auth/logout")).status_code == 200

    # The API-key dependencies call the session functions in their bodies, not as dependencies.
    # Admin checks use get_current_session, which get_current_user is built on.
    needs_session = {
        get_current_session,
        get_current_user,
        require_api_reader,
        require_api_writer,
    }
    may_use_session = {get_optional_current_user, get_optional_link_creator}
    required, optional = [], []
    public: set[tuple[str, str]] = set()
    for route in api_routes():
        calls = set(dependency_calls(route.dependant))
        if calls & needs_session:
            required.append(route)
        elif calls & may_use_session:
            optional.append(route)
        else:
            public.update((method, route.path) for method in route.methods or ())
    # A new route that reads the session some other way would show up here.
    assert public == {
        ("GET", "/"),
        ("GET", "/health"),
        ("GET", "/{short_code}"),
        ("GET", "/internal/domain-check"),
        ("POST", "/api/v1/auth/register"),
        ("POST", "/api/v1/auth/login"),
        ("POST", "/api/v1/auth/logout"),
        ("POST", "/api/v1/contact"),
    }
    # 53 routes on 2026-12-19; the floor only proves the walk found them.
    assert len(required) >= 50

    for route in required:
        path = re.sub(r"\{[^}]+\}", "1", route.path)
        for method in route.methods or ():
            res = await copy.request(method, path, json={})
            assert res.status_code == 401, (method, route.path, res.text)
            assert res.json() == {"detail": SESSION_EXPIRED_MESSAGE}, (method, route.path)

    # The one route where a session is optional treats an ended one as no session at all.
    assert {(method, route.path) for route in optional for method in route.methods or ()} == {
        ("POST", "/api/v1/links")
    }
    res = await copy.post("/api/v1/links", json={"url": "https://example.com/after-logout"})
    assert res.status_code == 201, res.text
    link = await pg_session.get(Link, res.json()["id"])
    assert link is not None and link.user_id is None
    res = await copy.post(
        "/api/v1/links?require_auth=true", json={"url": "https://example.com/after-logout"}
    )
    assert res.status_code == 401


def _token(user_id: int, password_hash: str, **changes: object) -> str:
    """A correctly signed session token; a change set to None leaves that claim out."""
    now = datetime.now(UTC)
    claims: dict[str, object] = {
        "sub": str(user_id),
        CREDENTIAL_CLAIM: credential_fingerprint(password_hash),
        "jti": "a-session-id",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=5)).timestamp()),
    }
    claims.update(changes)
    payload = {key: value for key, value in claims.items() if value is not None}
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=JWT_ALGORITHM)


@pytest.mark.parametrize(
    "changes",
    [
        {"jti": None},  # issued before session ids existed
        {"jti": ""},
        {"jti": "x" * 65},
        {"jti": 12345},
        {"exp": None},
    ],
    ids=["no-id", "empty-id", "long-id", "numeric-id", "no-expiry"],
)
async def test_tokens_without_a_usable_session_id_are_refused(
    api_client: ClientFactory, pg_session: AsyncSession, changes: dict[str, object]
) -> None:
    owner, user_id = await sign_up(api_client, "tess")
    user = await pg_session.get(User, user_id)
    assert user is not None
    client = await cookie_client(api_client, _token(user_id, user.password_hash, **changes))

    res = await client.get("/api/v1/auth/me")
    assert res.status_code == 401
    assert res.json() == {"detail": INVALID_SESSION_MESSAGE}
    # An optional session falls back to anonymous.
    res = await client.post("/api/v1/links", json={"url": "https://example.com/old-token"})
    assert res.status_code == 201
    link = await pg_session.get(Link, res.json()["id"])
    assert link is not None and link.user_id is None
    # The well-formed token works, so only the change above made the difference.
    valid = await cookie_client(api_client, _token(user_id, user.password_hash))
    assert (await valid.get("/api/v1/auth/me")).status_code == 200
    assert (await owner.get("/api/v1/auth/me")).status_code == 200


async def test_logout_deletes_the_rows_of_expired_tokens(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    now = datetime.now(UTC)
    pg_session.add_all(
        [
            RevokedSession(jti="expired-one", expires_at=now - timedelta(seconds=1)),
            RevokedSession(jti="still-usable", expires_at=now + timedelta(minutes=30)),
        ]
    )
    await pg_session.commit()
    owner, _ = await sign_up(api_client, "uma")
    token = session_token(owner)

    assert (await owner.post("/api/v1/auth/logout")).status_code == 200
    remaining = set(await pg_session.scalars(select(RevokedSession.jti)))
    session_id = jwt.decode(token, options={"verify_signature": False})["jti"]
    assert remaining == {"still-usable", session_id}


async def test_logout_without_a_valid_session_only_clears_cookies(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    expired = _token(1, "x", exp=int(datetime.now(UTC).timestamp()) - 60)
    for token in ("not-a-token", expired):
        client = await cookie_client(api_client, token)
        res = await client.post("/api/v1/auth/logout")
        assert res.status_code == 200
        assert clears_cookie(res, ACCESS_COOKIE_NAME)
    assert await revoked_count(pg_session) == 0


async def test_logout_signs_the_browser_out_even_if_the_database_fails(
    api_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner, _ = await sign_up(api_client, "vera")
    copy = await cookie_client(api_client, session_token(owner))

    async def broken(*_args: object) -> None:
        raise OperationalError("INSERT", {}, Exception("connection lost"))

    monkeypatch.setattr(routes, "end_session", broken)
    res = await owner.post("/api/v1/auth/logout")
    assert res.status_code == 503
    assert res.json() == {"detail": LOGOUT_INCOMPLETE_MESSAGE}
    assert clears_cookie(res, ACCESS_COOKIE_NAME)
    assert clears_cookie(res, CSRF_COOKIE_NAME)
    assert owner.cookies.get(ACCESS_COOKIE_NAME) is None
    # The 503 is honest: the session itself was not ended.
    assert (await copy.get("/api/v1/auth/me")).status_code == 200
