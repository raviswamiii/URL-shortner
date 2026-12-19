"""links: indexes in the order the link lists are shown

Revision ID: 0017_link_list_indexes
Revises: 0016_admin_two_factor
Create Date: 2026-12-19 12:00:00

Phase 10 (ADR-023), from the query review with 1,000,000 synthetic links: the owner's Links page
and the admin links list (and the admin overview's recent links) sorted every matching row on
each page, newest first. These indexes hold the rows in that order, so a page reads only its
own rows:

- `ix_links_owner_newest`: an owner's live links, newest first (also read backwards for
  "oldest first");
- `ix_links_newest`: all links, newest first, for the admin lists.

No rows change.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0017_link_list_indexes"
down_revision: str | None = "0016_admin_two_factor"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        "ix_links_owner_newest",
        "links",
        ["user_id", sa.text("created_at DESC"), sa.text("id DESC")],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )
    op.create_index("ix_links_newest", "links", [sa.text("created_at DESC"), sa.text("id DESC")])


def downgrade() -> None:
    op.drop_index("ix_links_newest", table_name="links")
    op.drop_index("ix_links_owner_newest", table_name="links")
