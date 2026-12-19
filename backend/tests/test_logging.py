"""Structured logs, request ids and the unexpected-error answer (Phase 10, ADR-023)."""

import json
import logging
import re
import sys

import pytest
from httpx import ASGITransport, AsyncClient

from app.database import engine
from app.logging_config import (
    JsonFormatter,
    TextFormatter,
    reset_request_id,
    set_request_id,
)
from main import UNEXPECTED_ERROR_MESSAGE, create_app
from tests.conftest import ClientFactory

REQUEST_ID = re.compile(r"[0-9a-f]{32}")


def _record(message: str, **extra: object) -> logging.LogRecord:
    record = logging.LogRecord("app.test", logging.INFO, __file__, 1, message, (), None)
    record.__dict__.update(extra)
    return record


async def test_every_response_carries_its_own_request_id(api_client: ClientFactory) -> None:
    client = await api_client()
    first = await client.get("/health")
    second = await client.get("/health")
    assert REQUEST_ID.fullmatch(first.headers["X-Request-ID"])
    assert first.headers["X-Request-ID"] != second.headers["X-Request-ID"]


async def test_each_request_is_logged_without_its_query_string(
    api_client: ClientFactory, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="app.requests")
    client = await api_client()
    res = await client.get("/health?email=someone@example.com")

    [line] = [record for record in caplog.records if record.name == "app.requests"]
    # The request fields arrive as logging "extra" attributes, unknown to LogRecord's type.
    fields = vars(line)
    assert (fields["method"], fields["path"], fields["status"]) == (
        "GET",
        "/health",
        res.status_code,
    )
    assert isinstance(fields["duration_ms"], float)
    assert "example.com" not in line.getMessage()


async def test_an_unexpected_error_is_logged_and_answered_with_a_plain_500(
    caplog: pytest.LogCaptureFixture,
) -> None:
    app = create_app()

    async def fail() -> None:
        raise RuntimeError("internal detail that must stay on the server")

    app.add_api_route("/api/v1/test-failure", fail)
    caplog.set_level(logging.INFO, logger="app.requests")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/test-failure")

    request_id = res.headers["X-Request-ID"]
    assert res.status_code == 500
    assert res.json() == {"detail": UNEXPECTED_ERROR_MESSAGE, "request_id": request_id}
    assert "internal detail" not in res.text
    # The other middleware still runs on the error answer.
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    error, line = [record for record in caplog.records if record.name == "app.requests"]
    assert error.levelno == logging.ERROR and error.exc_info is not None
    assert vars(line)["status"] == 500


def test_json_lines_carry_the_request_id_and_only_known_fields() -> None:
    token = set_request_id("abc123")
    try:
        try:
            raise ValueError("broken")
        except ValueError:
            record = _record("GET /x 200", method="GET", status=200, email="someone@example.com")
            record.exc_info = sys.exc_info()
            entry = json.loads(JsonFormatter().format(record))
    finally:
        reset_request_id(token)

    assert entry["message"] == "GET /x 200"
    assert (entry["level"], entry["logger"]) == ("INFO", "app.test")
    assert (entry["request_id"], entry["method"], entry["status"]) == ("abc123", "GET", 200)
    assert "email" not in entry
    assert "ValueError: broken" in entry["exception"]
    assert entry["time"].endswith("+00:00")


def test_text_lines_for_local_reading() -> None:
    line = TextFormatter().format(_record("started", status=200))
    assert line == "INFO: started [status=200]"


def test_sql_errors_leave_out_their_parameters() -> None:
    # Bound values can be emails or other user data; the engine keeps them out of errors and logs.
    assert engine.sync_engine.hide_parameters is True
