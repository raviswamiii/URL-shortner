"""users: drop the duplicate unique constraint on email

Revision ID: 0010_users_email_unique
Revises: 0009_api_keys
Create Date: 2026-12-18 10:00:00

Migration 0002 made `users.email` unique twice: the constraint `uq_users_email` and the unique
index `ix_users_email`. The model (`unique=True, index=True`) describes only the index, so
`alembic check` kept reporting the constraint. Emails stay unique through `ix_users_email`;
no rows change.
"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0010_users_email_unique"
down_revision: str | None = "0009_api_keys"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("uq_users_email", "users", type_="unique")


def downgrade() -> None:
    op.create_unique_constraint("uq_users_email", "users", ["email"])
