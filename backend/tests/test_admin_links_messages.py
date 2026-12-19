"""Link moderation, contact messages, statistics and the activity log (ADR-014)."""

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AdminActivityLog, ContactMessage
from tests.conftest import ClientFactory, sign_up


async def test_disable_enable_and_delete_links(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, _ = await sign_up(api_client, "uma")
    link = (
        await uma.post("/api/v1/links", json={"url": "https://example.com/bad", "alias": "badlink"})
    ).json()

    disabled = await admin.post(f"/api/v1/admin/links/{link['id']}/disable")
    assert disabled.status_code == 200, disabled.text
    assert disabled.json()["status"] == "disabled"
    assert disabled.json()["owner"]["email"] == "uma@example.com"
    assert (await admin.post(f"/api/v1/admin/links/{link['id']}/disable")).status_code == 409

    visit = await uma.get("/badlink", follow_redirects=False)
    assert visit.status_code == 410
    assert visit.json()["detail"] == "This short link has been disabled."

    # The owner still sees it, marked disabled, but can't edit it.
    mine = (await uma.get("/api/v1/links")).json()["items"]
    assert [item["status"] for item in mine] == ["disabled"]
    # Regression: moderation isn't an owner edit, so the dashboard doesn't show "Edited".
    assert mine[0]["updated_at"] is None
    assert (await uma.get("/api/v1/links", params={"status": "active"})).json()["total"] == 0
    summary = (await uma.get("/api/v1/links/summary")).json()
    assert summary["disabled"] == 1 and summary["active"] == 0
    edit = await uma.patch(f"/api/v1/links/{link['id']}", json={"url": "https://example.com/ok"})
    assert edit.status_code == 403

    enabled = await admin.post(f"/api/v1/admin/links/{link['id']}/enable")
    assert enabled.status_code == 200
    assert enabled.json()["status"] == "active"
    assert (await admin.post(f"/api/v1/admin/links/{link['id']}/enable")).status_code == 409
    assert (await uma.get("/badlink", follow_redirects=False)).status_code == 302

    deleted = await admin.delete(f"/api/v1/admin/links/{link['id']}")
    assert deleted.status_code == 200
    assert deleted.json()["status"] == "deleted"
    assert (await admin.delete(f"/api/v1/admin/links/{link['id']}")).status_code == 409
    assert (await admin.post(f"/api/v1/admin/links/{link['id']}/disable")).status_code == 409
    assert (await uma.get("/api/v1/links")).json()["total"] == 0
    assert (await admin.delete("/api/v1/admin/links/999999")).status_code == 404

    log = (
        await pg_session.scalars(
            select(AdminActivityLog).where(AdminActivityLog.target_type == "link")
        )
    ).all()
    assert [entry.action for entry in log] == ["link.disable", "link.enable", "link.delete"]
    assert {entry.target_label for entry in log} == {"badlink"}


async def test_owner_can_delete_a_disabled_link(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, _ = await sign_up(api_client, "uma")
    link = (await uma.post("/api/v1/links", json={"url": "https://example.com/x"})).json()
    await admin.post(f"/api/v1/admin/links/{link['id']}/disable")

    assert (await uma.delete(f"/api/v1/links/{link['id']}")).status_code == 204


async def test_link_list_filters_and_stats(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    uma, _ = await sign_up(api_client, "uma")
    ula, ula_id = await sign_up(api_client, "ula")

    active = (await uma.post("/api/v1/links", json={"url": "https://example.com/a"})).json()
    to_disable = (await uma.post("/api/v1/links", json={"url": "https://example.com/d"})).json()
    to_delete = (await uma.post("/api/v1/links", json={"url": "https://example.com/r"})).json()
    ula_link = (await ula.post("/api/v1/links", json={"url": "https://other.example.com/"})).json()
    anonymous = (
        await (await api_client()).post("/api/v1/links", json={"url": "https://anon.example.com/"})
    ).json()
    await admin.post(f"/api/v1/admin/links/{to_disable['id']}/disable")
    await admin.delete(f"/api/v1/admin/links/{to_delete['id']}")
    await admin.post(f"/api/v1/admin/users/{ula_id}/block")

    async def ids(**params: str) -> set[int]:
        res = await admin.get("/api/v1/admin/links", params=params)
        assert res.status_code == 200, res.text
        return {item["id"] for item in res.json()["items"]}

    assert await ids() == {
        active["id"],
        to_disable["id"],
        to_delete["id"],
        ula_link["id"],
        anonymous["id"],
    }
    assert await ids(status="active") == {active["id"], anonymous["id"]}
    assert await ids(status="disabled") == {to_disable["id"]}
    assert await ids(status="deleted") == {to_delete["id"]}
    assert await ids(status="owner_unavailable") == {ula_link["id"]}
    assert await ids(q="other.example") == {ula_link["id"]}
    assert await ids(q=active["short_code"]) == {active["id"]}

    items = (await admin.get("/api/v1/admin/links", params={"q": "other.example"})).json()["items"]
    assert items[0]["status"] == "active"
    assert items[0]["effective_status"] == "owner_unavailable"
    assert items[0]["owner"]["blocked"] is True
    anon_item = (await admin.get("/api/v1/admin/links", params={"q": "anon.example"})).json()
    assert anon_item["items"][0]["owner"] is None

    stats = (await admin.get("/api/v1/admin/stats")).json()
    assert stats["links"] == {
        "total": 5,
        "active": 2,
        "expired": 0,
        "disabled": 1,
        "deleted": 1,
        "owner_unavailable": 1,
    }
    assert stats["users"] == {"total": 3, "active": 2, "blocked": 1, "deleted": 0, "admins": 1}
    # Regression: recent accounts carry their real link counts (deleted links excluded).
    assert {user["email"]: user["link_count"] for user in stats["recent_users"]} == {
        "adam@example.com": 0,
        "uma@example.com": 2,
        "ula@example.com": 1,
    }
    assert len(stats["recent_links"]) == 5


async def test_contact_messages_can_be_handled_reopened_and_deleted(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    visitor = await api_client()
    for name in ["Ana Lima", "Bo Chen"]:
        sent = await visitor.post(
            "/api/v1/contact",
            json={
                "name": name,
                "email": f"{name.split()[0].lower()}@example.com",
                "topic": "Report a harmful link",
                "message": "This short link points to a phishing page.",
            },
        )
        assert sent.status_code == 201

    open_messages = (await admin.get("/api/v1/admin/messages")).json()
    assert open_messages["total"] == 2
    ana = next(item for item in open_messages["items"] if item["name"] == "Ana Lima")
    assert ana["handled_by"] is None

    handled = await admin.post(f"/api/v1/admin/messages/{ana['id']}/handled")
    assert handled.status_code == 200
    assert handled.json()["handled_by"]["name"] == "Adam"
    assert (await admin.post(f"/api/v1/admin/messages/{ana['id']}/handled")).status_code == 409
    assert (await admin.get("/api/v1/admin/messages")).json()["total"] == 1
    done = (await admin.get("/api/v1/admin/messages", params={"state": "handled"})).json()
    assert [item["id"] for item in done["items"]] == [ana["id"]]
    assert done["items"][0]["handled_by"]["name"] == "Adam"
    search = await admin.get("/api/v1/admin/messages", params={"state": "all", "q": "bo@"})
    assert search.json()["total"] == 1

    reopened = await admin.post(f"/api/v1/admin/messages/{ana['id']}/reopen")
    assert reopened.status_code == 200 and reopened.json()["handled_at"] is None
    assert (await admin.post(f"/api/v1/admin/messages/{ana['id']}/reopen")).status_code == 409

    assert (await admin.delete(f"/api/v1/admin/messages/{ana['id']}")).status_code == 204
    assert await pg_session.get(ContactMessage, ana["id"]) is None
    assert (await admin.delete(f"/api/v1/admin/messages/{ana['id']}")).status_code == 404

    delete_log = await pg_session.scalar(
        select(AdminActivityLog).where(AdminActivityLog.action == "message.delete")
    )
    assert delete_log is not None
    # The log keeps the id and topic, never the sender's email or message.
    assert delete_log.target_label == "Report a harmful link"
    assert "ana@example.com" not in str(delete_log.details)
    assert "phishing" not in str(delete_log.details)


async def test_activity_log_is_listed_filtered_and_append_only(
    api_client: ClientFactory, pg_session: AsyncSession
) -> None:
    admin, _ = await sign_up(api_client, "adam", role="admin", session=pg_session)
    owner, _ = await sign_up(api_client, "sara", role="super_admin", session=pg_session)
    _, uma_id = await sign_up(api_client, "uma")
    await admin.post(f"/api/v1/admin/users/{uma_id}/block")
    await owner.post(f"/api/v1/admin/users/{uma_id}/unblock")

    everything = (await admin.get("/api/v1/admin/activity")).json()
    assert [item["action"] for item in everything["items"]] == ["user.unblock", "user.block"]
    assert everything["items"][0]["admin_email"] == "sara@example.com"
    assert everything["items"][0]["admin_role"] == "super_admin"
    by_admin = (await admin.get("/api/v1/admin/activity", params={"q": "adam@"})).json()
    assert [item["action"] for item in by_admin["items"]] == ["user.block"]
    by_action = (
        await admin.get("/api/v1/admin/activity", params={"action": "user.unblock"})
    ).json()
    assert by_action["total"] == 1

    # No endpoint changes the log.
    assert (await owner.delete("/api/v1/admin/activity")).status_code == 405

    # And the database refuses changes even from SQL.
    for statement in [
        "UPDATE admin_activity_logs SET action = 'tampered'",
        "DELETE FROM admin_activity_logs",
        "TRUNCATE admin_activity_logs",
    ]:
        with pytest.raises(DBAPIError, match="append-only"):
            async with pg_session.begin_nested():
                await pg_session.execute(text(statement))
    remaining = (await pg_session.scalars(select(AdminActivityLog.action))).all()
    assert sorted(remaining) == ["user.block", "user.unblock"]
