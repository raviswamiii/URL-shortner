import logging
import time
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.admin.blocked_domains import router as blocked_domains_router
from app.admin.routes import router as admin_router
from app.admin.routes import super_router as super_admin_router
from app.admin.two_factor import router as two_factor_router
from app.analytics.routes import router as analytics_router
from app.api_keys.auth import RATE_LIMIT_STATE_KEY, rate_limit_headers
from app.api_keys.routes import router as api_keys_router
from app.config import settings
from app.database import engine
from app.domains.routes import router as domains_router
from app.logging_config import REQUEST_ID_HEADER, reset_request_id, set_request_id
from app.routes import router
from app.tracking.recorder import ClickWriter

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
}
# The API only serves JSON, redirects and one self-contained HTML page with inline styles.
CONTENT_SECURITY_POLICY = (
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; "
    "form-action 'none'; frame-ancestors 'none'"
)
# Swagger UI and ReDoc load their scripts from a CDN, so they are left without the strict CSP.
API_DOCS_PATHS = ("/docs", "/redoc")
UNEXPECTED_ERROR_MESSAGE = "Something went wrong on our side. Please try again later."

request_logger = logging.getLogger("app.requests")


@asynccontextmanager
async def lifespan(application: FastAPI):
    """On shutdown, write the clicks still waiting, then close the database connections."""
    try:
        yield
    finally:
        await application.state.click_writer.close()
        await engine.dispose()


def create_app() -> FastAPI:
    """Build and configure the FastAPI application."""
    # With admin 2FA on, refuse to start without its encryption key (ADR-023): admins couldn't
    # sign in anyway.
    if settings.admin_two_factor_enabled:
        settings.totp_keys  # noqa: B018 (raises ValueError when TOTP_ENCRYPTION_KEY is unset)
    docs_enabled = settings.enable_api_docs
    application = FastAPI(
        title="SHRTO9 Backend",
        lifespan=lifespan,
        docs_url="/docs" if docs_enabled else None,
        redoc_url="/redoc" if docs_enabled else None,
        openapi_url="/openapi.json" if docs_enabled else None,
    )
    # One click writer per app (and so per worker process), in the app's event loop.
    application.state.click_writer = ClickWriter()

    # Registered first, so it runs inside the other middleware: its 500 answer still gets the
    # security and CORS headers.
    @application.middleware("http")
    async def request_context(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        """Give the request an id (in every log entry and the `X-Request-ID` header), log one
        line for it, and answer an unexpected error with a plain 500 instead of its details."""
        request_id = uuid4().hex
        token = set_request_id(request_id)
        started = time.perf_counter()
        try:
            try:
                response = await call_next(request)
            except Exception:
                request_logger.exception("Unexpected error")
                response = JSONResponse(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    content={"detail": UNEXPECTED_ERROR_MESSAGE, "request_id": request_id},
                )
            # The path only: query strings can hold search terms or emails.
            request_logger.info(
                "%s %s %s",
                request.method,
                request.url.path,
                response.status_code,
                extra={
                    "method": request.method,
                    "path": request.url.path,
                    "status": response.status_code,
                    "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                },
            )
        finally:
            reset_request_id(token)
        response.headers[REQUEST_ID_HEADER] = request_id
        return response

    @application.middleware("http")
    async def add_security_headers(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        response = await call_next(request)
        response.headers.update(SECURITY_HEADERS)
        # Requests made with an API key report the key's rate limit budget (ADR-020).
        rate_limit = getattr(request.state, RATE_LIMIT_STATE_KEY, None)
        if rate_limit is not None and rate_limit.limit > 0:
            response.headers.update(rate_limit_headers(rate_limit))
        if not request.url.path.startswith(API_DOCS_PATHS):
            response.headers["Content-Security-Policy"] = CONTENT_SECURITY_POLICY
        # HSTS is only meaningful over HTTPS, which is when secure cookies are enabled.
        if settings.cookie_secure:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token", "Authorization"],
    )
    # Admin routes come first: the catch-all short-code redirect is registered last.
    application.include_router(admin_router)
    application.include_router(super_admin_router)
    application.include_router(two_factor_router)
    application.include_router(blocked_domains_router)
    application.include_router(analytics_router)
    application.include_router(domains_router)
    application.include_router(api_keys_router)
    application.include_router(router)
    return application


app = create_app()
