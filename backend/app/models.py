from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Longest custom alias plus headroom; generated codes are 7 characters.
SHORT_CODE_MAX_LENGTH = 64
MAX_DEFAULT_EXPIRY_DAYS = 3650
MIN_CONTACT_MESSAGE_LENGTH = 10
MAX_CONTACT_MESSAGE_LENGTH = 5000


class User(Base):
    """Registered user account stored in PostgreSQL."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    # Days until new links expire; NULL means new links never expire.
    default_expiry_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint(
            f"default_expiry_days BETWEEN 1 AND {MAX_DEFAULT_EXPIRY_DAYS}",
            name="default_expiry_days_range",
        ),
    )


class Link(Base):
    """Shortened URL record stored in PostgreSQL."""

    __tablename__ = "links"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    short_code: Mapped[str] = mapped_column(
        String(SHORT_CODE_MAX_LENGTH), unique=True, index=True, nullable=False
    )
    original_url: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[int | None] = mapped_column(
        BigInteger,
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    tags: Mapped[list[str]] = mapped_column(
        ARRAY(String(32)),
        server_default=text("'{}'"),
        default=list,
        nullable=False,
    )
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Soft delete: the row (and its short code) is kept so the code can never be reused.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (Index("ix_links_tags", "tags", postgresql_using="gin"),)


class ContactMessage(Base):
    """Message sent from the public Contact page, kept until the team replies by email."""

    __tablename__ = "contact_messages"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    topic: Mapped[str] = mapped_column(String(40), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint(
            f"char_length(message) BETWEEN {MIN_CONTACT_MESSAGE_LENGTH} "
            f"AND {MAX_CONTACT_MESSAGE_LENGTH}",
            name="message_length",
        ),
    )
