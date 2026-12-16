"""link management: aliases, tags, expiry, soft delete, account default expiry

Revision ID: 0003_link_management
Revises: 0002_users_and_owner
Create Date: 2026-12-16 18:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003_link_management"
down_revision: str | None = "0002_users_and_owner"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Custom aliases can be up to 50 characters; generated codes stay at 7.
    op.alter_column(
        "links",
        "short_code",
        existing_type=sa.String(length=16),
        type_=sa.String(length=64),
        existing_nullable=False,
    )
    op.add_column(
        "links",
        sa.Column(
            "tags",
            postgresql.ARRAY(sa.String(length=32)),
            server_default=sa.text("'{}'"),
            nullable=False,
        ),
    )
    op.add_column("links", sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("links", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("links", sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_links_tags", "links", ["tags"], unique=False, postgresql_using="gin")

    op.add_column("users", sa.Column("default_expiry_days", sa.Integer(), nullable=True))
    op.create_check_constraint(
        op.f("ck_users_default_expiry_days_range"),
        "users",
        "default_expiry_days BETWEEN 1 AND 3650",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_users_default_expiry_days_range"), "users", type_="check")
    op.drop_column("users", "default_expiry_days")

    op.drop_index("ix_links_tags", table_name="links", postgresql_using="gin")
    op.drop_column("links", "updated_at")
    op.drop_column("links", "deleted_at")
    op.drop_column("links", "expires_at")
    op.drop_column("links", "tags")
    # Fails if any alias longer than 16 characters exists; rename or delete those rows first.
    op.alter_column(
        "links",
        "short_code",
        existing_type=sa.String(length=64),
        type_=sa.String(length=16),
        existing_nullable=False,
    )
