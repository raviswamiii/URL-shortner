from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.exc import IntegrityError

from app.config import settings
from app.database import get_db
from app.models import Link, User
from app.routes import anon_rate_limiter
from app.security import (
    ACCESS_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    JWT_ALGORITHM,
    hash_password,
    verify_password,
)
from main import create_app


class FakeAuthSession:
    """In-memory async session supporting User and Link operations for isolated API tests."""

    def __init__(self) -> None:
        self.users: dict[int, User] = {}
        self.links: dict[int, Link] = {}
        self._pending: list[User | Link] = []
        self._next_user_id = 1
        self._next_link_id = 1

    def add(self, obj: User | Link) -> None:
        self._pending.append(obj)

    async def execute(self, statement):
        sql = str(statement)
        params = statement.compile().params

        if "FROM users" in sql:
            if "WHERE users.email" in sql:
                email = next(iter(params.values()), None)
                match = next((u for u in self.users.values() if u.email == email), None)
                return _Result([match] if match else [])
            if "WHERE users.id" in sql:
                user_id = next(iter(params.values()), None)
                match = self.users.get(user_id)
                return _Result([match] if match else [])

        if "FROM links" in sql:
            if "WHERE links.user_id" in sql:
                uid = next(iter(params.values()), None)
                rows = [lk for lk in self.links.values() if lk.user_id == uid]
                rows.sort(key=lambda item: (item.created_at, item.id), reverse=True)
                return _Result(rows)
            if "WHERE links.id" in sql:
                lid = next(iter(params.values()), None)
                match = self.links.get(lid)
                return _Result([match] if match else [])
            if "WHERE links.short_code" in sql:
                code = next(iter(params.values()), None)
                match = next((lk for lk in self.links.values() if lk.short_code == code), None)
                return _Result([match] if match else [])

        return _Result([])

    async def commit(self) -> None:
        for obj in self._pending:
            if isinstance(obj, User):
                if any(u.email == obj.email for u in self.users.values()):
                    raise IntegrityError("INSERT", {}, Exception("duplicate email"))
                obj.id = self._next_user_id
                obj.created_at = datetime.now(UTC)
                self._next_user_id += 1
                self.users[obj.id] = obj
            elif isinstance(obj, Link):
                if any(lk.short_code == obj.short_code for lk in self.links.values()):
                    raise IntegrityError("INSERT", {}, Exception("duplicate code"))
                obj.id = self._next_link_id
                obj.created_at = datetime.now(UTC)
                self._next_link_id += 1
                self.links[obj.id] = obj
        self._pending.clear()

    async def rollback(self) -> None:
        self._pending.clear()

    async def refresh(self, _obj: User | Link) -> None:
        return None


class _Result:
    def __init__(self, rows: list) -> None:
        self._rows = rows

    def scalar_one_or_none(self):
        return self._rows[0] if self._rows else None

    def scalars(self):
        return self

    def all(self) -> list:
        return list(self._rows)


async def _make_client(session: FakeAuthSession) -> AsyncIterator[AsyncClient]:
    app = create_app()

    async def override_get_db() -> AsyncIterator[FakeAuthSession]:
        yield session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://localhost:8000") as c:
        yield c


@pytest.fixture(autouse=True)
def _reset_rate_limiter() -> None:
    anon_rate_limiter.reset()
    yield
    anon_rate_limiter.reset()


def test_argon2_password_hashing_and_verification() -> None:
    hashed = hash_password("correct horse battery staple")
    assert hashed != "correct horse battery staple"
    assert verify_password("correct horse battery staple", hashed) is True
    assert verify_password("wrong password", hashed) is False


async def test_register_login_me_and_logout_with_csrf_and_httponly_cookies() -> None:
    session = FakeAuthSession()
    async for client in _make_client(session):
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "name": "Alice",
                "email": "Alice@Example.com",
                "password": "password123",
                "terms_accepted": True,
            },
        )
        assert reg.status_code == 201
        reg_body = reg.json()
        assert reg_body["user"]["email"] == "alice@example.com"
        assert reg_body["csrf_token"]
        assert ACCESS_COOKIE_NAME in client.cookies
        assert CSRF_COOKIE_NAME in client.cookies

        # HttpOnly attribute must be set on the access cookie.
        set_cookie_headers = reg.headers.get_list("set-cookie")
        access_header = next(
            h for h in set_cookie_headers if h.startswith(f"{ACCESS_COOKIE_NAME}=")
        )
        assert "HttpOnly" in access_header
        assert "SameSite=lax" in access_header

        # Duplicate email is rejected with 409.
        dup = await client.post(
            "/api/v1/auth/register",
            json={
                "name": "Alice 2",
                "email": "alice@example.com",
                "password": "password123",
                "terms_accepted": True,
            },
        )
        assert dup.status_code == 409

        # Authenticated /me returns user + csrf_token.
        me = await client.get("/api/v1/auth/me")
        assert me.status_code == 200
        assert me.json()["user"]["email"] == "alice@example.com"

        # Logout fails without CSRF header, and fails with disallowed Origin.
        no_csrf = await client.post("/api/v1/auth/logout")
        assert no_csrf.status_code == 403

        bad_origin = await client.post(
            "/api/v1/auth/logout",
            headers={"X-CSRF-Token": reg_body["csrf_token"], "Origin": "https://evil.example"},
        )
        assert bad_origin.status_code == 403

        ok_logout = await client.post(
            "/api/v1/auth/logout",
            headers={"X-CSRF-Token": reg_body["csrf_token"], "Origin": "http://localhost:3000"},
        )
        assert ok_logout.status_code == 200
        assert (await client.get("/api/v1/auth/me")).status_code == 401

        # Wrong password rejected; valid login succeeds.
        bad_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "alice@example.com", "password": "wrong-password"},
        )
        assert bad_login.status_code == 401

        good_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "alice@example.com", "password": "password123"},
        )
        assert good_login.status_code == 200
        assert good_login.json()["user"]["name"] == "Alice"


async def test_expired_session_returns_401() -> None:
    session = FakeAuthSession()
    async for client in _make_client(session):
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "name": "Bob",
                "email": "bob@example.com",
                "password": "password123",
                "terms_accepted": True,
            },
        )
        user_id = reg.json()["user"]["id"]

        expired_at = int((datetime.now(UTC) - timedelta(minutes=5)).timestamp())
        expired_token = jwt.encode(
            {"sub": str(user_id), "exp": expired_at},
            settings.jwt_secret_key,
            algorithm=JWT_ALGORITHM,
        )
        client.cookies.set(ACCESS_COOKIE_NAME, expired_token)

        res = await client.get("/api/v1/auth/me")
        assert res.status_code == 401
        assert "expired" in res.json()["detail"].lower()


async def test_link_ownership_authorization_and_bearer_fallback() -> None:
    session = FakeAuthSession()
    async for client_a in _make_client(session):
        # Unauthenticated private endpoints return 401.
        assert (await client_a.get("/api/v1/links")).status_code == 401
        assert (await client_a.get("/api/v1/links/1")).status_code == 401

        # Anonymous link creation sets user_id=None.
        anon = await client_a.post("/api/v1/links", json={"url": "https://example.com/anon"})
        assert anon.status_code == 201
        anon_id = anon.json()["id"]
        assert anon.json()["user_id"] is None

        # Register user A and create an owned link (requires CSRF header).
        reg_a = await client_a.post(
            "/api/v1/auth/register",
            json={
                "name": "User A",
                "email": "a@example.com",
                "password": "password123",
                "terms_accepted": True,
            },
        )
        csrf_a = reg_a.json()["csrf_token"]
        user_a_id = reg_a.json()["user"]["id"]

        no_csrf_create = await client_a.post(
            "/api/v1/links",
            json={"url": "https://example.com/owned-a"},
        )
        assert no_csrf_create.status_code == 403

        owned_a = await client_a.post(
            "/api/v1/links",
            json={"url": "https://example.com/owned-a"},
            headers={"X-CSRF-Token": csrf_a},
        )
        assert owned_a.status_code == 201
        owned_a_id = owned_a.json()["id"]
        assert owned_a.json()["user_id"] == user_a_id

        # User A sees only their own link, and cannot read anonymous link.
        listed = await client_a.get("/api/v1/links")
        assert listed.status_code == 200
        assert [item["id"] for item in listed.json()] == [owned_a_id]
        assert (await client_a.get(f"/api/v1/links/{owned_a_id}")).status_code == 200
        assert (await client_a.get(f"/api/v1/links/{anon_id}")).status_code == 403
        assert (await client_a.get("/api/v1/links/9999")).status_code == 404

    # Register user B in a fresh client and confirm they cannot access user A's link.
    async for client_b in _make_client(session):
        await client_b.post(
            "/api/v1/auth/register",
            json={
                "name": "User B",
                "email": "b@example.com",
                "password": "password123",
                "terms_accepted": True,
            },
        )
        assert (await client_b.get("/api/v1/links")).json() == []
        assert (await client_b.get(f"/api/v1/links/{owned_a_id}")).status_code == 403

    # Future Bearer token compatibility works on /api/v1/links.
    async for bearer_client in _make_client(session):
        from app.security import create_access_token

        token = create_access_token(user_a_id)
        res = await bearer_client.get(
            "/api/v1/links",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 200
        assert [item["id"] for item in res.json()] == [owned_a_id]


async def test_anonymous_shorten_rate_limit() -> None:
    session = FakeAuthSession()
    original_limit = anon_rate_limiter.max_requests
    anon_rate_limiter.max_requests = 2
    try:
        async for client in _make_client(session):
            r1 = await client.post("/api/v1/links", json={"url": "https://example.com/1"})
            r2 = await client.post("/api/v1/links", json={"url": "https://example.com/2"})
            r3 = await client.post("/api/v1/links", json={"url": "https://example.com/3"})

            assert r1.status_code == 201
            assert r2.status_code == 201
            assert r3.status_code == 429
            assert "Retry-After" in r3.headers
    finally:
        anon_rate_limiter.max_requests = original_limit
