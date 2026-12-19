"""admin two-factor authentication: user 2FA columns and recovery codes

Revision ID: 0016_admin_two_factor
Revises: 0015_revoked_sessions
Create Date: 2026-12-18 21:00:00

Phase 10 (ADR-023): TOTP two-factor authentication, required for admins and super admins.
`users` gains the encrypted authenticator secret, when 2FA was set up, the last accepted time
step and the one-time setup code (SHA-256 hash and expiry). Recovery codes get their own table,
hashed. Every new column is nullable, so existing rows need no change: after the upgrade every
admin must set 2FA up with a setup code. Downgrading drops the columns and codes, which turns
2FA off for everyone.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0016_admin_two_factor"
down_revision: str | None = "0015_revoked_sessions"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("totp_secret", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("totp_enabled_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("totp_last_step", sa.BigInteger(), nullable=True))
    op.add_column("users", sa.Column("totp_setup_code_hash", sa.CHAR(length=64), nullable=True))
    op.add_column(
        "users",
        sa.Column("totp_setup_code_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_check_constraint(
        op.f("ck_users_totp_setup_code_complete"),
        "users",
        "(totp_setup_code_hash IS NULL) = (totp_setup_code_expires_at IS NULL)",
    )
    op.create_check_constraint(
        op.f("ck_users_totp_enabled_has_secret"),
        "users",
        "totp_enabled_at IS NULL OR totp_secret IS NOT NULL",
    )
    op.create_table(
        "totp_recovery_codes",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("code_hash", sa.CHAR(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_totp_recovery_codes_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_totp_recovery_codes")),
        sa.UniqueConstraint("user_id", "code_hash", name=op.f("uq_totp_recovery_codes_user_id")),
    )


def downgrade() -> None:
    op.drop_table("totp_recovery_codes")
    op.drop_constraint(op.f("ck_users_totp_enabled_has_secret"), "users", type_="check")
    op.drop_constraint(op.f("ck_users_totp_setup_code_complete"), "users", type_="check")
    op.drop_column("users", "totp_setup_code_expires_at")
    op.drop_column("users", "totp_setup_code_hash")
    op.drop_column("users", "totp_last_step")
    op.drop_column("users", "totp_enabled_at")
    op.drop_column("users", "totp_secret")
