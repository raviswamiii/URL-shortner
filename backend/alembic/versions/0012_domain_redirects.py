"""domains: root and not-found redirect URLs

Revision ID: 0012_domain_redirects
Revises: 0011_clicks_clicked_at
Create Date: 2026-12-18 15:00:00

Two optional, owner-chosen redirects per branded domain (the roadmap's "domain-specific
redirects"): where `https://<domain>/` goes, and where unknown codes on the domain go. Both
columns are nullable with no default, so every existing domain keeps answering 404 as before.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0012_domain_redirects"
down_revision: str | None = "0011_clicks_clicked_at"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("domains", sa.Column("root_redirect_url", sa.Text(), nullable=True))
    op.add_column("domains", sa.Column("not_found_redirect_url", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("domains", "not_found_redirect_url")
    op.drop_column("domains", "root_redirect_url")
