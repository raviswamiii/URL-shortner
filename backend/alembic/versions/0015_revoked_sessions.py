"""revoked_sessions: session tokens ended at logout

Revision ID: 0015_revoked_sessions
Revises: 0014_blocked_domains
Create Date: 2026-12-18 20:00:00

Phase 10 (ADR-023): every session token carries an id (`jti`). Logging out stores it here, and
a stored id is refused until the token's own expiry, after which the row is deleted. A logged
table on purpose: after a crash the rows must still be there. Downgrading drops the table, which
brings back the sessions ended at logout that have not expired yet.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0015_revoked_sessions"
down_revision: str | None = "0014_blocked_domains"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "revoked_sessions",
        sa.Column("jti", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("jti", name=op.f("pk_revoked_sessions")),
    )
    op.create_index(op.f("ix_revoked_sessions_expires_at"), "revoked_sessions", ["expires_at"])


def downgrade() -> None:
    op.drop_index(op.f("ix_revoked_sessions_expires_at"), table_name="revoked_sessions")
    op.drop_table("revoked_sessions")
