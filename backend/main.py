from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import create_async_engine

logger = logging.getLogger(__name__)

# Load backend/.env regardless of the working directory uvicorn is started from.
load_dotenv(Path(__file__).resolve().parent / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL environment variable is required")

engine = create_async_engine(DATABASE_URL, pool_pre_ping=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Dispose the async database engine cleanly on shutdown."""
    try:
        yield
    finally:
        await engine.dispose()


app = FastAPI(title="SHRTO9 Backend", lifespan=lifespan)


@app.get("/health")
async def health_check() -> dict[str, str]:
    """Verify PostgreSQL connectivity using a minimal SELECT 1 query."""
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except (SQLAlchemyError, OSError) as exc:
        logger.exception("Database health check failed: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Database connection failed") from exc

    return {"status": "ok", "database": "connected"}
