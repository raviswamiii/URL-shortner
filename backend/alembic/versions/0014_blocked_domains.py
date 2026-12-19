"""blocked_domains: destination domains admins refuse

Revision ID: 0014_blocked_domains
Revises: 0013_rate_limit_counters
Create Date: 2026-12-18 19:00:00

Phase 10 (ADR-023): admins can block a destination domain (and its subdomains) for new links and
destination changes. Existing links are never re-checked. The table starts empty; downgrading
drops it and every block in it.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0014_blocked_domains"
down_revision: str | None = "0013_rate_limit_counters"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "blocked_domains",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("hostname", sa.String(length=253), nullable=False),
        sa.Column("reason", sa.String(length=255), nullable=False),
        sa.Column("created_by", sa.BigInteger(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            name=op.f("fk_blocked_domains_created_by_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_blocked_domains")),
        sa.UniqueConstraint("hostname", name=op.f("uq_blocked_domains_hostname")),
    )


def downgrade() -> None:
    op.drop_table("blocked_domains")
