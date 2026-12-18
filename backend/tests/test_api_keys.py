"""Public REST API with API keys (Phase 9, ADR-020). PostgreSQL integration tests."""

import hashlib
import json
import re
from collections.abc import Callable, Iterator
from pathlib import Path

import pytest
from fastapi import APIRouter
from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

import main
from app.api_keys.auth import (
    API_KEY_DEPENDENCIES,
    FULL_ACCESS_DEPENDENCIES,
    INVALID_KEY_MESSAGE,
    MALFORMED_HEADER_MESSAGE,
    READ_ONLY_KEY_MESSAGE,
    api_key_failure_rate_limiter,
    api_key_rate_limiter,
)
from app.api_keys.routes import MAX_API_KEYS_PER_ACCOUNT, api_key_create_rate_limiter
from app.models import AdminActivityLog, ApiKey, Link
from app.rate_limit import SlidingWindowRateLimiter
from app.routes import password_change_rate_limiter
from app.security import API_KEY_NOT_ACCEPTED_MESSAGE, get_current_user, get_optional_current_user
from tests.conftest import ClientFactory, sign_up

# The test password sign_up() registers every account with.
SIGN_UP_PHRASE = "password123"
KEY_PATTERN = re.compile(r"shrto9_[A-Za-z0-9_-]{43}")
UNKNOWN_KEY = "shrto9_" + "A" * 43
REPO_ROOT = Path(__file__).resolve().parents[2]
DOCS_FILE = REPO_ROOT / "frontend" / "src" / "content" / "apiEndpoints.json"

SetLimit = Callable[[SlidingWindowRateLimiter, int], None]


async def create_key(client: AsyncClient, name: str = "Script", access: str = "full") -> dict:
    res = await client.post(
        "/api/v1/api-keys", json={"name": name, "access": access, "password": SIGN_UP_PHRASE}
    )
    assert res.status_code == 201, res.text
    return res.json()


async def key_client(api_client: ClientFactory, secret: str) -> AsyncClient:
    """A client like a program's: no cookies, no CSRF token, no Origin header, only the key."""
    client = await api_client()
    del client.headers["Origin"]
    client.headers["Authorization"] = f"Bearer {secret}"
    return client


async def link_count(session: AsyncSession) -> int:
    return (await session.execute(select(func.count()).select_from(Link))).scalar_one()


async def owned_link(client: AsyncClient, url: str = "https://example.com/a") -> dict:
    res = await client.post("/api/v1/links", params={"require_auth": "true"}, json={"url": url})
    assert res.status_code == 201, res.text
    return res.json()


@pytest.fixture
def limit_of() -> Iterator[SetLimit]:
    """Change a rate limiter's budget for one test; restored afterwards."""
    changed: list[tuple[SlidingWindowRateLimiter, int]] = []

    def set_limit(limiter: SlidingWindowRateLimiter, max_requests: int) -> None:
        changed.append((limiter, limiter.max_requests))
        limiter.max_requests = max_requests

    yield set_limit
    for limiter, original in reversed(changed):
        limiter.max_requests = original


# Management: browser session + CSRF only.


async def test_create_list_and_revoke_a_key(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, owner_id = await sign_up(api_client, "kira")
    res = await owner.post(
        "/api/v1/api-keys",
        json={"name": "  Zapier   sync ", "access": "full", "password": SIGN_UP_PHRASE},
    )
    assert res.status_code == 201, res.text
    assert res.headers["Cache-Control"] == "no-store"
    body = res.json()
    secret = body["secret"]
    assert KEY_PATTERN.fullmatch(secret)
    assert body["api_key"]["name"] == "Zapier sync"
    assert body["api_key"]["prefix"] == secret[:12]
    assert body["api_key"]["access"] == "full"
    assert body["api_key"]["last_used_at"] is None

    # Only a SHA-256 digest is stored; the key itself is nowhere in the row.
    key_id = body["api_key"]["id"]
    row = await pg_session.get(ApiKey, key_id)
    assert row is not None and row.user_id == owner_id
    assert row.key_hash == hashlib.sha256(secret.encode()).hexdigest()
    assert secret not in {row.name, row.prefix, row.key_hash}

    # The list never shows the key again.
    listed = await owner.get("/api/v1/api-keys")
    assert listed.status_code == 200
    assert listed.json()["limit"] == MAX_API_KEYS_PER_ACCOUNT
    assert [item["id"] for item in listed.json()["items"]] == [key_id]
    assert "secret" not in listed.json()["items"][0]
    assert secret not in listed.text

    # Another account can't see or revoke it.
    other, _ = await sign_up(api_client, "omar")
    assert (await other.get("/api/v1/api-keys")).json()["items"] == []
    assert (await other.delete(f"/api/v1/api-keys/{key_id}")).status_code == 404

    assert (await owner.delete(f"/api/v1/api-keys/{key_id}")).status_code == 204
    assert (await owner.get("/api/v1/api-keys")).json()["items"] == []
    assert (await owner.delete(f"/api/v1/api-keys/{key_id}")).status_code == 404


async def test_creating_a_key_validates_input_and_needs_the_password(
    api_client: ClientFactory,
) -> None:
    owner, _ = await sign_up(api_client, "kira")
    wrong = await owner.post(
        "/api/v1/api-keys", json={"name": "CI", "access": "read", "password": "not-my-password"}
    )
    assert wrong.status_code == 400
    assert wrong.json() == {"detail": "Your password is incorrect."}

    for payload in (
        {"name": "   ", "access": "read", "password": SIGN_UP_PHRASE},
        {"name": "x" * 61, "access": "read", "password": SIGN_UP_PHRASE},
        {"name": "CI", "access": "admin", "password": SIGN_UP_PHRASE},
        {"name": "CI", "access": "read", "password": ""},
        {"name": "CI", "access": "read"},
    ):
        assert (await owner.post("/api/v1/api-keys", json=payload)).status_code == 422, payload
    assert (await owner.get("/api/v1/api-keys")).json()["items"] == []


async def test_an_account_can_have_ten_live_keys(
    api_client: ClientFactory, limit_of: SetLimit
) -> None:
    limit_of(api_key_create_rate_limiter, 100)
    owner, _ = await sign_up(api_client, "kira")
    keys = [await create_key(owner, name=f"Key {n}") for n in range(MAX_API_KEYS_PER_ACCOUNT)]

    over = await owner.post(
        "/api/v1/api-keys", json={"name": "One more", "access": "read", "password": SIGN_UP_PHRASE}
    )
    assert over.status_code == 409
    assert "up to 10 API keys" in over.json()["detail"]

    # Revoked keys don't count.
    assert (await owner.delete(f"/api/v1/api-keys/{keys[0]['api_key']['id']}")).status_code == 204
    await create_key(owner, name="Replacement")


async def test_key_creation_is_rate_limited_per_account(
    api_client: ClientFactory, limit_of: SetLimit
) -> None:
    limit_of(api_key_create_rate_limiter, 2)
    owner, _ = await sign_up(api_client, "kira")
    wrong = {"name": "CI", "access": "read", "password": "guessing-1"}
    assert (await owner.post("/api/v1/api-keys", json=wrong)).status_code == 400
    await create_key(owner)
    limited = await owner.post("/api/v1/api-keys", json=wrong)
    assert limited.status_code == 429
    assert "Retry-After" in limited.headers

    # Another account has its own budget.
    other, _ = await sign_up(api_client, "omar")
    await create_key(other)


async def test_key_management_needs_a_session_and_csrf(api_client: ClientFactory) -> None:
    owner, _ = await sign_up(api_client, "kira")
    created = await create_key(owner)
    key_id = created["api_key"]["id"]

    # The session cookie alone is not enough to change anything.
    csrf = owner.headers.pop("X-CSRF-Token")
    payload = {"name": "CI", "access": "full", "password": SIGN_UP_PHRASE}
    assert (await owner.post("/api/v1/api-keys", json=payload)).status_code == 403
    assert (await owner.delete(f"/api/v1/api-keys/{key_id}")).status_code == 403
    owner.headers["X-CSRF-Token"] = csrf

    # Keys can't manage keys, even a full-access one.
    program = await key_client(api_client, created["secret"])
    for method, path in (
        ("GET", "/api/v1/api-keys"),
        ("POST", "/api/v1/api-keys"),
        ("DELETE", f"/api/v1/api-keys/{key_id}"),
    ):
        res = await program.request(method, path, json=payload)
        assert res.status_code == 401, (method, path)
        assert res.json() == {"detail": API_KEY_NOT_ACCEPTED_MESSAGE}

    # A key next to a valid session cookie is still refused.
    owner.headers["Authorization"] = f"Bearer {created['secret']}"
    assert (await owner.get("/api/v1/api-keys")).status_code == 401
    del owner.headers["Authorization"]

    anonymous = await api_client()
    assert (await anonymous.get("/api/v1/api-keys")).status_code == 401
    items = (await owner.get("/api/v1/api-keys")).json()["items"]
    assert [item["id"] for item in items] == [key_id]


# Using keys.


async def test_a_full_key_works_on_every_documented_endpoint(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, owner_id = await sign_up(api_client, "kira")
    program = await key_client(api_client, (await create_key(owner))["secret"])

    created = await program.post(
        "/api/v1/links", json={"url": "https://example.com/from-api", "tags": ["api"]}
    )
    assert created.status_code == 201, created.text
    link = created.json()
    assert link["user_id"] == owner_id
    assert created.headers["X-RateLimit-Limit"] == str(api_key_rate_limiter.max_requests)
    first_remaining = int(created.headers["X-RateLimit-Remaining"])

    listed = await program.get("/api/v1/links")
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()["items"]] == [link["id"]]
    assert int(listed.headers["X-RateLimit-Remaining"]) == first_remaining - 1

    assert (await program.get(f"/api/v1/links/{link['id']}")).json()["url"] == link["url"]
    taken = await program.get("/api/v1/links/availability", params={"alias": link["short_code"]})
    assert taken.status_code == 200 and taken.json()["available"] is False
    free = await program.get("/api/v1/links/availability", params={"alias": "kira-free-alias"})
    assert free.json() == {"alias": "kira-free-alias", "available": True, "reason": None}
    patched = await program.patch(f"/api/v1/links/{link['id']}", json={"tags": ["api", "v2"]})
    assert patched.status_code == 200, patched.text
    assert patched.json()["tags"] == ["api", "v2"]
    assert (await program.get("/api/v1/tags")).json() == ["api", "v2"]
    assert (await program.get(f"/api/v1/links/{link['id']}/analytics")).status_code == 200
    assert (await program.get("/api/v1/analytics")).status_code == 200
    assert (await program.get("/api/v1/domains")).status_code == 200
    assert (await program.delete(f"/api/v1/links/{link['id']}")).status_code == 204
    assert (await program.get(f"/api/v1/links/{link['id']}")).status_code == 404

    # Browser-session responses carry no key rate limit headers.
    assert "X-RateLimit-Limit" not in (await owner.get("/api/v1/links")).headers

    # Use is recorded.
    key_row = (await pg_session.execute(select(ApiKey))).scalars().one()
    assert key_row.last_used_at is not None


async def test_a_read_only_key_cannot_change_anything(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "kira")
    link = await owned_link(owner)
    reader = await key_client(api_client, (await create_key(owner, access="read"))["secret"])

    for path in (
        "/api/v1/links",
        f"/api/v1/links/{link['id']}",
        f"/api/v1/links/{link['id']}/analytics",
        "/api/v1/analytics",
        "/api/v1/tags",
        "/api/v1/domains",
        "/api/v1/links/availability?alias=reader-check",
    ):
        assert (await reader.get(path)).status_code == 200, path

    before = await link_count(pg_session)
    for method, path, payload in (
        ("POST", "/api/v1/links", {"url": "https://example.com/b"}),
        ("PATCH", f"/api/v1/links/{link['id']}", {"url": "https://example.com/changed"}),
        ("DELETE", f"/api/v1/links/{link['id']}", None),
    ):
        res = await reader.request(method, path, json=payload)
        assert res.status_code == 403, (method, path, res.text)
        assert res.json() == {"detail": READ_ONLY_KEY_MESSAGE}
    assert await link_count(pg_session) == before
    unchanged = await owner.get(f"/api/v1/links/{link['id']}")
    assert unchanged.json()["url"] == "https://example.com/a"


def _dependency_calls(dependant: Dependant) -> list[object]:
    calls: list[object] = []
    for dependency in dependant.dependencies:
        calls.append(dependency.call)
        calls.extend(_dependency_calls(dependency))
    return calls


def _api_routes() -> list[APIRoute]:
    """Every route of the routers main.py includes."""
    routers = [value for value in vars(main).values() if isinstance(value, APIRouter)]
    return [route for router in routers for route in router.routes if isinstance(route, APIRoute)]


def _key_routes() -> dict[tuple[str, str], str]:
    """(method, path) -> "read" or "full" for every route that accepts API keys."""
    found = {}
    for route in _api_routes():
        calls = _dependency_calls(route.dependant)
        if not any(call in API_KEY_DEPENDENCIES for call in calls):
            continue
        access = "full" if any(call in FULL_ACCESS_DEPENDENCIES for call in calls) else "read"
        for method in route.methods:
            found[(method, route.path)] = access
    return found


def test_only_the_allow_listed_routes_take_keys() -> None:
    assert _key_routes() == {
        ("POST", "/api/v1/links"): "full",
        ("GET", "/api/v1/links"): "read",
        ("GET", "/api/v1/links/availability"): "read",
        ("GET", "/api/v1/links/{link_id}"): "read",
        ("PATCH", "/api/v1/links/{link_id}"): "full",
        ("DELETE", "/api/v1/links/{link_id}"): "full",
        ("GET", "/api/v1/links/{link_id}/analytics"): "read",
        ("GET", "/api/v1/analytics"): "read",
        ("GET", "/api/v1/tags"): "read",
        ("GET", "/api/v1/domains"): "read",
    }


async def test_every_other_signed_in_endpoint_refuses_keys(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    # A super admin's full-access key: if a session-only endpoint took keys, it would succeed.
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    program = await key_client(api_client, (await create_key(owner))["secret"])

    session_routes = []
    for route in _api_routes():
        calls = _dependency_calls(route.dependant)
        if any(call in API_KEY_DEPENDENCIES for call in calls):
            continue
        if any(call in (get_current_user, get_optional_current_user) for call in calls):
            session_routes.append(route)
    assert len(session_routes) >= 25

    for route in session_routes:
        path = re.sub(r"\{[^}]+\}", "1", route.path)
        for method in route.methods:
            res = await program.request(method, path, json={})
            assert res.status_code == 401, (method, route.path, res.text)
            assert res.json() == {"detail": API_KEY_NOT_ACCEPTED_MESSAGE}

    assert (await owner.get("/api/v1/auth/me")).status_code == 200


async def test_bad_keys_are_refused_and_never_fall_back(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "kira")
    link = await owned_link(owner)
    before = await link_count(pg_session)

    for key in (UNKNOWN_KEY, "not-a-key", "shrto9_" + "A" * 42 + "!"):
        client = await api_client()
        client.headers["Authorization"] = f"Bearer {key}"
        res = await client.post("/api/v1/links", json={"url": "https://example.com/anon"})
        assert res.status_code == 401, key
        assert res.json() == {"detail": INVALID_KEY_MESSAGE}
        assert res.headers["WWW-Authenticate"] == "Bearer"
        assert key not in res.text

    for header in ("Basic a2lyYTpwYXNzd29yZA==", "Bearer", "Token abc"):
        client = await api_client()
        client.headers["Authorization"] = header
        res = await client.get("/api/v1/links")
        assert res.status_code == 401, header
        assert res.json() == {"detail": MALFORMED_HEADER_MESSAGE}

    # An invalid key never becomes an anonymous link.
    assert await link_count(pg_session) == before

    # A bogus key next to a valid cookie doesn't reach the session, so it can't skip CSRF.
    owner.headers.pop("X-CSRF-Token")
    owner.headers["Authorization"] = f"Bearer {UNKNOWN_KEY}"
    res = await owner.patch(f"/api/v1/links/{link['id']}", json={"url": "https://evil.example"})
    assert res.status_code == 401
    del owner.headers["Authorization"]
    assert (await owner.get(f"/api/v1/links/{link['id']}")).json()["url"] == "https://example.com/a"


async def test_the_key_decides_the_account_and_other_links_stay_hidden(
    api_client: ClientFactory,
) -> None:
    alice, _ = await sign_up(api_client, "alice")
    bob, bob_id = await sign_up(api_client, "bob")
    alices_link = await owned_link(alice)
    bobs_secret = (await create_key(bob))["secret"]

    # Bob's key sent from Alice's browser acts as Bob.
    alice.headers["Authorization"] = f"Bearer {bobs_secret}"
    assert (await alice.get(f"/api/v1/links/{alices_link['id']}")).status_code == 404
    created = await alice.post("/api/v1/links", json={"url": "https://example.com/b"})
    assert created.json()["user_id"] == bob_id
    del alice.headers["Authorization"]

    program = await key_client(api_client, bobs_secret)
    link_path = f"/api/v1/links/{alices_link['id']}"
    for method, path, payload in (
        ("GET", link_path, None),
        ("PATCH", link_path, {"url": "https://example.com/x"}),
        ("DELETE", link_path, None),
        ("GET", f"{link_path}/analytics", None),
    ):
        assert (await program.request(method, path, json=payload)).status_code == 404, method
    assert (await alice.get(link_path)).json()["url"] == "https://example.com/a"


async def test_revoked_blocked_and_deleted_accounts_stop_at_once(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    owner, owner_id = await sign_up(api_client, "kira")
    first = await create_key(owner, name="First")
    second = await create_key(owner, name="Second")
    first_program = await key_client(api_client, first["secret"])
    second_program = await key_client(api_client, second["secret"])
    assert (await first_program.get("/api/v1/links")).status_code == 200

    assert (await owner.delete(f"/api/v1/api-keys/{first['api_key']['id']}")).status_code == 204
    revoked = await first_program.get("/api/v1/links")
    assert revoked.status_code == 401
    assert revoked.json() == {"detail": INVALID_KEY_MESSAGE}

    assert (await admin.post(f"/api/v1/admin/users/{owner_id}/block")).status_code == 200
    blocked = await second_program.get("/api/v1/links")
    assert blocked.status_code == 403
    assert blocked.json() == {"detail": "This account has been blocked."}
    assert (await admin.post(f"/api/v1/admin/users/{owner_id}/unblock")).status_code == 200
    assert (await second_program.get("/api/v1/links")).status_code == 200

    deleted = await admin.request(
        "DELETE", f"/api/v1/admin/users/{owner_id}", json={"confirm_email": "kira@example.com"}
    )
    assert deleted.status_code == 200, deleted.text
    assert (await second_program.get("/api/v1/links")).status_code == 401


async def test_each_key_has_its_own_rate_limit(
    api_client: ClientFactory, limit_of: SetLimit
) -> None:
    limit_of(api_key_rate_limiter, 3)
    owner, _ = await sign_up(api_client, "kira")
    program = await key_client(api_client, (await create_key(owner, name="A"))["secret"])
    other = await key_client(api_client, (await create_key(owner, name="B"))["secret"])

    remaining = []
    for _ in range(3):
        res = await program.get("/api/v1/links")
        assert res.status_code == 200
        assert res.headers["X-RateLimit-Limit"] == "3"
        remaining.append(res.headers["X-RateLimit-Remaining"])
    assert remaining == ["2", "1", "0"]

    limited = await program.get("/api/v1/links")
    assert limited.status_code == 429
    assert limited.headers["X-RateLimit-Remaining"] == "0"
    assert int(limited.headers["Retry-After"]) >= 1
    assert (await other.get("/api/v1/links")).status_code == 200


async def test_failed_key_attempts_are_rate_limited_per_ip(
    api_client: ClientFactory, limit_of: SetLimit
) -> None:
    limit_of(api_key_failure_rate_limiter, 3)
    owner, _ = await sign_up(api_client, "kira")
    guesser = await key_client(api_client, UNKNOWN_KEY)
    assert [(await guesser.get("/api/v1/links")).status_code for _ in range(3)] == [401] * 3
    limited = await guesser.get("/api/v1/links")
    assert limited.status_code == 429
    assert "Retry-After" in limited.headers

    # A valid key from the same address is unaffected.
    program = await key_client(api_client, (await create_key(owner))["secret"])
    assert (await program.get("/api/v1/links")).status_code == 200


# Password changes.


async def test_keys_survive_a_password_change_unless_revoked(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    owner, _ = await sign_up(api_client, "kira")
    program = await key_client(api_client, (await create_key(owner, name="A"))["secret"])
    other_program = await key_client(api_client, (await create_key(owner, name="B"))["secret"])
    other_session = await api_client()
    login = await other_session.post(
        "/api/v1/auth/login", json={"email": "kira@example.com", "password": SIGN_UP_PHRASE}
    )
    assert login.status_code == 200

    kept = await owner.post(
        "/api/v1/account/password",
        json={"current_password": SIGN_UP_PHRASE, "new_password": "second-password"},
    )
    assert kept.status_code == 200, kept.text
    assert kept.json() == {"revoked_api_keys": 0}
    assert (await program.get("/api/v1/links")).status_code == 200
    assert (await owner.get("/api/v1/auth/me")).status_code == 200
    assert (await other_session.get("/api/v1/auth/me")).status_code == 401

    revoked = await owner.post(
        "/api/v1/account/password",
        json={
            "current_password": "second-password",
            "new_password": "third-password",
            "revoke_api_keys": True,
        },
    )
    assert revoked.status_code == 200, revoked.text
    assert revoked.json() == {"revoked_api_keys": 2}
    assert (await program.get("/api/v1/links")).status_code == 401
    assert (await other_program.get("/api/v1/links")).status_code == 401
    assert (await owner.get("/api/v1/api-keys")).json()["items"] == []
    live = await pg_session.execute(
        select(func.count()).select_from(ApiKey).where(ApiKey.revoked_at.is_(None))
    )
    assert live.scalar_one() == 0

    relogin = await (await api_client()).post(
        "/api/v1/auth/login", json={"email": "kira@example.com", "password": "third-password"}
    )
    assert relogin.status_code == 200


async def test_password_change_checks(api_client: ClientFactory, limit_of: SetLimit) -> None:
    owner, _ = await sign_up(api_client, "kira")
    secret = (await create_key(owner))["secret"]
    change = {"current_password": SIGN_UP_PHRASE, "new_password": "a-new-password"}

    wrong = await owner.post(
        "/api/v1/account/password", json={**change, "current_password": "not-it"}
    )
    assert wrong.status_code == 400
    same = await owner.post(
        "/api/v1/account/password", json={**change, "new_password": SIGN_UP_PHRASE}
    )
    assert same.status_code == 400
    short = await owner.post("/api/v1/account/password", json={**change, "new_password": "short"})
    assert short.status_code == 422

    program = await key_client(api_client, secret)
    assert (await program.post("/api/v1/account/password", json=change)).status_code == 401

    csrf = owner.headers.pop("X-CSRF-Token")
    assert (await owner.post("/api/v1/account/password", json=change)).status_code == 403
    owner.headers["X-CSRF-Token"] = csrf

    # Two attempts so far reached the rate limiter (wrong and same); the third is refused.
    limit_of(password_change_rate_limiter, 2)
    limited = await owner.post(
        "/api/v1/account/password", json={**change, "current_password": "not-it"}
    )
    assert limited.status_code == 429
    assert "Retry-After" in limited.headers


async def test_admin_password_change_can_revoke_keys(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    program = await key_client(api_client, (await create_key(admin))["secret"])

    kept = await admin.post(
        "/api/v1/admin/password",
        json={"current_password": SIGN_UP_PHRASE, "new_password": "second-password"},
    )
    assert kept.status_code == 200, kept.text
    assert (await program.get("/api/v1/links")).status_code == 200

    revoked = await admin.post(
        "/api/v1/admin/password",
        json={
            "current_password": "second-password",
            "new_password": "third-password",
            "revoke_api_keys": True,
        },
    )
    assert revoked.status_code == 200, revoked.text
    assert (await program.get("/api/v1/links")).status_code == 401

    entries = (
        await pg_session.execute(
            select(AdminActivityLog.details)
            .where(AdminActivityLog.action == "admin.password_change")
            .order_by(AdminActivityLog.id)
        )
    ).scalars()
    assert list(entries) == [{}, {"revoked_api_keys": 1}]


# Documentation.


def test_documented_endpoints_match_the_routes_that_take_keys() -> None:
    """The /api-docs page lists exactly the endpoints that accept keys, with the right access."""
    if not DOCS_FILE.exists():
        pytest.skip("frontend/src/content/apiEndpoints.json is not available.")
    documented = {
        (endpoint["method"], re.sub(r"\{[^}]+\}", "{}", endpoint["path"])): endpoint["access"]
        for endpoint in json.loads(DOCS_FILE.read_text(encoding="utf-8"))["endpoints"]
    }
    actual = {
        (method, re.sub(r"\{[^}]+\}", "{}", path)): access
        for (method, path), access in _key_routes().items()
    }
    assert documented == actual
