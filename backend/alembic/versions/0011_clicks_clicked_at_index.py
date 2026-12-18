"""clicks: index on clicked_at for the retention purge

Revision ID: 0011_clicks_clicked_at
Revises: 0010_users_email_unique
Create Date: 2026-12-18 12:00:00

`python -m app.cli purge-old-clicks` deletes clicks older than the retention period by
`clicked_at` alone; without this index each run would scan the whole table. No rows change.
"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0011_clicks_clicked_at"
down_revision: str | None = "0010_users_email_unique"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index("ix_clicks_clicked_at", "clicks", ["clicked_at"])


def downgrade() -> None:
    op.drop_index("ix_clicks_clicked_at", table_name="clicks")
