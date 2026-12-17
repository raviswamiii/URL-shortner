"""admin roles: user roles, blocking, soft-deleted users, disabled links, append-only audit log

Revision ID: 0005_admin_roles
Revises: 0004_contact_messages
Create Date: 2026-12-17 10:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0005_admin_roles"
down_revision: str | None = "0004_contact_messages"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Existing accounts get the default role "user" (ADR-014).
    op.add_column(
        "users",
        sa.Column("role", sa.String(length=16), server_default=sa.text("'user'"), nullable=False),
    )
    op.create_check_constraint(
        op.f("ck_users_role_allowed"),
        "users",
        "role IN ('user', 'admin', 'super_admin')",
    )
    op.add_column("users", sa.Column("blocked_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "users",
        sa.Column(
            "must_change_password",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    op.add_column("links", sa.Column("disabled_at", sa.DateTime(timezone=True), nullable=True))

    op.add_column(
        "contact_messages",
        sa.Column("handled_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("contact_messages", sa.Column("handled_by", sa.BigInteger(), nullable=True))
    op.create_foreign_key(
        op.f("fk_contact_messages_handled_by_users"),
        "contact_messages",
        "users",
        ["handled_by"],
        ["id"],
        ondelete="SET NULL",
    )

    op.create_table(
        "admin_activity_logs",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("admin_id", sa.BigInteger(), nullable=False),
        sa.Column("admin_email", sa.String(length=255), nullable=False),
        sa.Column("admin_role", sa.String(length=16), nullable=False),
        sa.Column("action", sa.String(length=40), nullable=False),
        sa.Column("target_type", sa.String(length=20), nullable=False),
        sa.Column("target_id", sa.BigInteger(), nullable=False),
        sa.Column("target_label", sa.String(length=255), nullable=False),
        sa.Column(
            "details",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        # RESTRICT, not SET NULL: SET NULL would UPDATE log rows, which the trigger below rejects.
        sa.ForeignKeyConstraint(
            ["admin_id"],
            ["users.id"],
            name=op.f("fk_admin_activity_logs_admin_id_users"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_admin_activity_logs")),
    )
    op.create_index(op.f("ix_admin_activity_logs_admin_id"), "admin_activity_logs", ["admin_id"])
    op.create_index(op.f("ix_admin_activity_logs_action"), "admin_activity_logs", ["action"])
    op.create_index(
        op.f("ix_admin_activity_logs_created_at"), "admin_activity_logs", ["created_at"]
    )

    # Append-only at the database level: no application code, admin or SQL client can change
    # or remove an entry without first dropping this trigger.
    op.execute(
        """
        CREATE FUNCTION admin_activity_logs_reject_change() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'admin_activity_logs is append-only';
        END;
        $$
        """
    )
    op.execute(
        """
        CREATE TRIGGER admin_activity_logs_append_only
        BEFORE UPDATE OR DELETE ON admin_activity_logs
        FOR EACH ROW EXECUTE FUNCTION admin_activity_logs_reject_change()
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS admin_activity_logs_append_only ON admin_activity_logs")
    op.execute("DROP FUNCTION IF EXISTS admin_activity_logs_reject_change()")
    op.drop_index(op.f("ix_admin_activity_logs_created_at"), table_name="admin_activity_logs")
    op.drop_index(op.f("ix_admin_activity_logs_action"), table_name="admin_activity_logs")
    op.drop_index(op.f("ix_admin_activity_logs_admin_id"), table_name="admin_activity_logs")
    op.drop_table("admin_activity_logs")

    op.drop_constraint(
        op.f("fk_contact_messages_handled_by_users"), "contact_messages", type_="foreignkey"
    )
    op.drop_column("contact_messages", "handled_by")
    op.drop_column("contact_messages", "handled_at")

    op.drop_column("links", "disabled_at")

    op.drop_column("users", "must_change_password")
    op.drop_column("users", "deleted_at")
    op.drop_column("users", "blocked_at")
    op.drop_constraint(op.f("ck_users_role_allowed"), "users", type_="check")
    op.drop_column("users", "role")
