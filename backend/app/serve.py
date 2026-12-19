"""Start the API server (Phase 10): the supported way to run the backend, locally and in production.

    python -m app.serve [--host 127.0.0.1] [--port 8000] [--reload] [--workers N]

Run it from `backend/`. It is Uvicorn with its own proxy-header handling turned off: by default
Uvicorn believes `X-Forwarded-For` from 127.0.0.1, and with every address in the header trusted
it picks the leftmost one, which the client chose. The visitor's address comes from
`app/client_ip.py` instead, and `TRUSTED_PROXY_IPS` is the only setting for it.

Starting with plain `uvicorn main:app` brings Uvicorn's localhost trust back; don't do that
anywhere a proxy runs on the same machine.
"""

import argparse
import logging
import logging.config

import uvicorn

from app.config import settings
from app.logging_config import logging_config

logger = logging.getLogger("app.serve")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.serve", description="Start the API.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--reload", action="store_true", help="restart on code changes (dev)")
    parser.add_argument("--workers", type=int, default=1, help="worker processes")
    return parser


def trusted_proxies_description() -> str:
    networks = settings.trusted_proxy_networks
    return ", ".join(str(network) for network in networks) if networks else "none"


def main(argv: list[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    log_config = logging_config(settings.log_level, settings.log_format)
    logging.config.dictConfig(log_config)
    logger.info("Trusted proxies (TRUSTED_PROXY_IPS): %s", trusted_proxies_description())
    uvicorn.run(
        "main:app",
        host=args.host,
        port=args.port,
        reload=args.reload,
        workers=None if args.reload else args.workers,
        proxy_headers=False,
        server_header=False,
        # Every process (workers, the reloaded server) logs through app/logging_config.py; the
        # app logs each request itself, without the IP address and query string.
        log_config=log_config,
        access_log=False,
    )


if __name__ == "__main__":
    main()
