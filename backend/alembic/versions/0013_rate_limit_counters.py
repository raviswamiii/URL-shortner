"""rate_limit_counters: shared rate limit counts (UNLOGGED)

Revision ID: 0013_rate_limit_counters
Revises: 0012_domain_redirects
Create Date: 2026-12-18 18:00:00

Phase 10 (ADR-023): rate limits move from each worker's memory to PostgreSQL, so every worker
shares one count. The table is UNLOGGED: writes skip the write-ahead log, and after a crash
PostgreSQL empties it, which only resets the counts. It holds no personal data (counter names
are keyed hashes), and downgrading simply drops it.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0013_rate_limit_counters"
down_revision: str | None = "0012_domain_redirects"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "rate_limit_counters",
        sa.Column("bucket", sa.String(length=160), nullable=False),
        sa.Column("window_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("count > 0", name=op.f("ck_rate_limit_counters_count_positive")),
        sa.PrimaryKeyConstraint("bucket", "window_start", name=op.f("pk_rate_limit_counters")),
        prefixes=["UNLOGGED"],
    )
    op.create_index(
        op.f("ix_rate_limit_counters_expires_at"), "rate_limit_counters", ["expires_at"]
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_rate_limit_counters_expires_at"), table_name="rate_limit_counters")
    op.drop_table("rate_limit_counters")
