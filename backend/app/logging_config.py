"""Application logs (Phase 10, ADR-023): one JSON object per line on standard error.

Every entry carries the time (UTC), level, logger and message, and, during a request, that
request's id, which the response also returns in `X-Request-ID`, so a report from a user can be
matched to the server's log. Only the fields listed in `REQUEST_FIELDS` may be added with
`extra=`. Logs hold no personal data: no IP addresses, query strings, emails or SQL parameters
(the engine hides those, `app/database.py`).

`LOG_FORMAT=text` gives plain lines for reading on a developer machine.
"""

import json
import logging
from contextvars import ContextVar, Token
from datetime import UTC, datetime
from typing import Any

REQUEST_ID_HEADER = "X-Request-ID"
# Fields the request log line adds (`main.py`); anything else passed in `extra=` is left out.
REQUEST_FIELDS = ("method", "path", "status", "duration_ms")

_request_id: ContextVar[str | None] = ContextVar("request_id", default=None)


def set_request_id(request_id: str) -> Token[str | None]:
    return _request_id.set(request_id)


def reset_request_id(token: Token[str | None]) -> None:
    _request_id.reset(token)


def _fields(record: logging.LogRecord) -> dict[str, Any]:
    fields: dict[str, Any] = {}
    request_id = _request_id.get()
    if request_id is not None:
        fields["request_id"] = request_id
    for name in REQUEST_FIELDS:
        if hasattr(record, name):
            fields[name] = getattr(record, name)
    return fields


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry: dict[str, Any] = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            **_fields(record),
        }
        if record.exc_info:
            entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(entry, default=str)


class TextFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        fields = " ".join(f"{name}={value}" for name, value in _fields(record).items())
        line = f"{record.levelname}: {record.getMessage()}" + (f" [{fields}]" if fields else "")
        if record.exc_info:
            line += "\n" + self.formatException(record.exc_info)
        return line


def logging_config(level: str, log_format: str) -> dict[str, Any]:
    """`logging.config.dictConfig` settings, also given to Uvicorn so that its worker and reload
    processes log the same way. Uvicorn's own access log stays off: it records client IP
    addresses and query strings, and the app logs each request itself."""
    formatter = JsonFormatter if log_format == "json" else TextFormatter
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {"default": {"()": f"{__name__}.{formatter.__name__}"}},
        "handlers": {
            "default": {
                "class": "logging.StreamHandler",
                "formatter": "default",
                "stream": "ext://sys.stderr",
            }
        },
        "root": {"handlers": ["default"], "level": level},
        "loggers": {
            "uvicorn": {"handlers": [], "propagate": True},
            "uvicorn.error": {"handlers": [], "propagate": True},
            "uvicorn.access": {"handlers": [], "propagate": False},
        },
    }
