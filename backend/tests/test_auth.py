from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import jwt
from httpx import ASGITransport, AsyncClient
from sqlalchemy.exc import IntegrityError

from app.config import settings
from app.database import get_db
from app.models import Link, User
from app.routes import anon_rate_limiter, login_rate_limiter, register_rate_limiter
from app.security import (
    ACCESS_COOKIE_NAME,
    CREDENTIAL_CLAIM,
    CSRF_COOKIE_NAME,
    DUMMY_PASSWORD_HASH,
    JWT_ALGORITHM,
    credential_fingerprint,
    hash_password,
    verify_password,
)
from main import create_app
from tests.conftest import use_memory_rate_limits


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
                if match and "JOIN users" in sql:
                    # The redirect loads (link, owner) in one query.
                    return _Result([(match, self.users.get(match.user_id))])
                return _Result([match] if match else [])

        return _Result([])

    async def scalar(self, statement):
        # The destination checks (app/abuse.py): these fakes have no blocked or branded domains.
        # Nor ended sessions: revocation is tested on PostgreSQL (test_session_revocation.py).
        sql = str(statement)
        if "FROM blocked_domains" in sql or "FROM domains" in sql or "FROM revoked_sessions" in sql:
            return None
        raise NotImplementedError(sql)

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

    def one_or_none(self):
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
    use_memory_rate_limits(app)
    # Browsers always send Origin on writes; verify_csrf requires it (ADR-014).
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://localhost:8000",
        headers={"Origin": "http://localhost:3000"},
    ) as c:
        yield c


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

        # A complete session token, as the app issues them, that expired 5 minutes ago.
        issued_at = datetime.now(UTC) - timedelta(minutes=65)
        expired_token = jwt.encode(
            {
                "sub": str(user_id),
                CREDENTIAL_CLAIM: credential_fingerprint(session.users[user_id].password_hash),
                "jti": "expired-session",
                "iat": int(issued_at.timestamp()),
                "exp": int((issued_at + timedelta(minutes=60)).timestamp()),
            },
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

        # User A can read their own link but not the anonymous one. (Listing, with its search
        # and paging, is covered by the PostgreSQL integration tests.)
        assert (await client_a.get(f"/api/v1/links/{owned_a_id}")).status_code == 200
        # Links the user doesn't own answer like missing ones (404), so IDs reveal nothing.
        assert (await client_a.get(f"/api/v1/links/{anon_id}")).status_code == 404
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
        assert (await client_b.get(f"/api/v1/links/{owned_a_id}")).status_code == 404

    # Bearer means an API key only (ADR-020): a session token sent as Bearer is refused.
    async for bearer_client in _make_client(session):
        from app.security import create_access_token

        token = create_access_token(session.users[user_a_id])
        res = await bearer_client.get(
            f"/api/v1/links/{owned_a_id}",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 401
        assert token not in res.text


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


async def test_require_auth_create_rejects_missing_or_expired_session() -> None:
    session = FakeAuthSession()
    async for client in _make_client(session):
        # No session at all: the dashboard must not get an unowned link.
        missing = await client.post(
            "/api/v1/links?require_auth=true",
            json={"url": "https://example.com/dashboard"},
        )
        assert missing.status_code == 401
        assert "expired" in missing.json()["detail"].lower()

        # An expired session cookie is rejected the same way.
        expired_at = int((datetime.now(UTC) - timedelta(minutes=5)).timestamp())
        expired_token = jwt.encode(
            {"sub": "1", "exp": expired_at},
            settings.jwt_secret_key,
            algorithm=JWT_ALGORITHM,
        )
        client.cookies.set(ACCESS_COOKIE_NAME, expired_token)
        expired = await client.post(
            "/api/v1/links?require_auth=true",
            json={"url": "https://example.com/dashboard"},
        )
        assert expired.status_code == 401
        assert session.links == {}

        # A valid session still creates an owned link.
        client.cookies.clear()
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "name": "Dana",
                "email": "dana@example.com",
                "password": "password123",
                "terms_accepted": True,
            },
        )
        owned = await client.post(
            "/api/v1/links?require_auth=true",
            json={"url": "https://example.com/dashboard"},
            headers={"X-CSRF-Token": reg.json()["csrf_token"]},
        )
        assert owned.status_code == 201
        assert owned.json()["user_id"] == reg.json()["user"]["id"]


async def test_login_and_register_are_rate_limited_per_ip() -> None:
    session = FakeAuthSession()
    original = (login_rate_limiter.max_requests, register_rate_limiter.max_requests)
    login_rate_limiter.max_requests = 2
    register_rate_limiter.max_requests = 2
    try:
        async for client in _make_client(session):
            login_statuses = [
                (
                    await client.post(
                        "/api/v1/auth/login",
                        json={"email": "nobody@example.com", "password": "wrong-password"},
                    )
                ).status_code
                for _ in range(3)
            ]
            assert login_statuses == [401, 401, 429]

            register_statuses = []
            for index in range(3):
                res = await client.post(
                    "/api/v1/auth/register",
                    json={
                        "name": "Spam",
                        "email": f"spam{index}@example.com",
                        "password": "password123",
                        "terms_accepted": True,
                    },
                )
                register_statuses.append(res.status_code)
            assert register_statuses == [201, 201, 429]
            assert "Retry-After" in res.headers
    finally:
        login_rate_limiter.max_requests, register_rate_limiter.max_requests = original


async def test_login_with_unknown_email_still_verifies_a_password(monkeypatch) -> None:
    verified_hashes: list[str] = []

    def recording_verify(password: str, password_hash: str) -> bool:
        verified_hashes.append(password_hash)
        return verify_password(password, password_hash)

    monkeypatch.setattr("app.routes.verify_password", recording_verify)
    session = FakeAuthSession()
    async for client in _make_client(session):
        res = await client.post(
            "/api/v1/auth/login",
            json={"email": "ghost@example.com", "password": "password123"},
        )
        assert res.status_code == 401
        # The dummy hash is checked so unknown emails cost the same Argon2 time.
        assert verified_hashes == [DUMMY_PASSWORD_HASH]
