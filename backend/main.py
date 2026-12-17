from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.admin.routes import router as admin_router
from app.admin.routes import super_router as super_admin_router
from app.analytics.routes import router as analytics_router
from app.api_keys.auth import RATE_LIMIT_STATE_KEY, rate_limit_headers
from app.api_keys.routes import router as api_keys_router
from app.config import settings
from app.database import engine
from app.domains.routes import router as domains_router
from app.routes import router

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


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Dispose the async database engine cleanly on shutdown."""
    try:
        yield
    finally:
        await engine.dispose()


def create_app() -> FastAPI:
    """Build and configure the FastAPI application."""
    docs_enabled = settings.enable_api_docs
    application = FastAPI(
        title="SHRTO9 Backend",
        lifespan=lifespan,
        docs_url="/docs" if docs_enabled else None,
        redoc_url="/redoc" if docs_enabled else None,
        openapi_url="/openapi.json" if docs_enabled else None,
    )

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
    application.include_router(analytics_router)
    application.include_router(domains_router)
    application.include_router(api_keys_router)
    application.include_router(router)
    return application


app = create_app()
