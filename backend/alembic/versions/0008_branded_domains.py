"""branded domains: domains table, links.domain_id, short codes unique per domain (Phase 7)

Revision ID: 0008_branded_domains
Revises: 0007_clicks
Create Date: 2026-12-17 22:00:00

Existing links keep domain_id NULL (the default domain), so they behave exactly as before.
The global unique index and constraint on links.short_code are replaced by
UNIQUE NULLS NOT DISTINCT (short_code, domain_id) (PostgreSQL 15+; the project runs 16), which
keeps default-domain codes unique among themselves.

Downgrade fails if the same code is used on more than one domain, rather than lose links.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0008_branded_domains"
down_revision: str | None = "0007_clicks"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "domains",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("hostname", sa.String(length=253), nullable=False),
        sa.Column("verification_token", sa.String(length=64), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_check_error", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "hostname = lower(hostname)", name=op.f("ck_domains_hostname_lowercase")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_domains_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_domains")),
    )
    op.create_index("ix_domains_user_id", "domains", ["user_id"])
    op.create_index(
        "uq_domains_hostname_verified",
        "domains",
        ["hostname"],
        unique=True,
        postgresql_where=sa.text("verified_at IS NOT NULL AND deleted_at IS NULL"),
    )
    op.create_index(
        "uq_domains_user_id_hostname",
        "domains",
        ["user_id", "hostname"],
        unique=True,
        postgresql_where=sa.text("deleted_at IS NULL"),
    )

    op.add_column("links", sa.Column("domain_id", sa.BigInteger(), nullable=True))
    op.create_foreign_key(
        op.f("fk_links_domain_id_domains"),
        "links",
        "domains",
        ["domain_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_links_domain_id", "links", ["domain_id"])
    op.execute(
        "ALTER TABLE links ADD CONSTRAINT uq_links_short_code_domain_id "
        "UNIQUE NULLS NOT DISTINCT (short_code, domain_id)"
    )
    op.drop_constraint("uq_links_short_code", "links", type_="unique")
    op.drop_index("ix_links_short_code", table_name="links")


def downgrade() -> None:
    # Fails (and changes nothing) if a code exists on more than one domain.
    op.create_index("ix_links_short_code", "links", ["short_code"], unique=True)
    op.create_unique_constraint("uq_links_short_code", "links", ["short_code"])
    op.drop_constraint("uq_links_short_code_domain_id", "links", type_="unique")
    op.drop_index("ix_links_domain_id", table_name="links")
    op.drop_constraint(op.f("fk_links_domain_id_domains"), "links", type_="foreignkey")
    op.drop_column("links", "domain_id")

    op.drop_index("uq_domains_user_id_hostname", table_name="domains")
    op.drop_index("uq_domains_hostname_verified", table_name="domains")
    op.drop_index("ix_domains_user_id", table_name="domains")
    op.drop_table("domains")
