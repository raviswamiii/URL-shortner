"""audit log hardening: reject TRUNCATE, log the owner's CLI changes

Revision ID: 0006_audit_log_hardening
Revises: 0005_admin_roles
Create Date: 2026-12-17 18:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0006_audit_log_hardening"
down_revision: str | None = "0005_admin_roles"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Row triggers don't fire on TRUNCATE, so the 0005 trigger alone let anyone with table access
    # empty the log. This statement-level trigger reuses the same rejecting function.
    op.execute(
        """
        CREATE TRIGGER admin_activity_logs_no_truncate
        BEFORE TRUNCATE ON admin_activity_logs
        FOR EACH STATEMENT EXECUTE FUNCTION admin_activity_logs_reject_change()
        """
    )

    # Changes made with the owner's server command (`python -m app.cli`) are logged too. They have
    # no admin account behind them, so admin_id may be NULL, but only for those entries.
    op.alter_column("admin_activity_logs", "admin_id", existing_type=sa.BigInteger(), nullable=True)
    op.create_check_constraint(
        op.f("ck_admin_activity_logs_actor_present"),
        "admin_activity_logs",
        "admin_id IS NOT NULL OR admin_role = 'cli'",
    )


def downgrade() -> None:
    # Fails while CLI entries exist (admin_id NULL): they can't be removed from an append-only log.
    op.drop_constraint(
        op.f("ck_admin_activity_logs_actor_present"), "admin_activity_logs", type_="check"
    )
    op.alter_column(
        "admin_activity_logs", "admin_id", existing_type=sa.BigInteger(), nullable=False
    )
    op.execute("DROP TRIGGER IF EXISTS admin_activity_logs_no_truncate ON admin_activity_logs")
