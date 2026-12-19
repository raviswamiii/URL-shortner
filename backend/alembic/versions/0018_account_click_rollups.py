"""account click rollups for the analytics overview

Revision ID: 0018_account_click_rollups
Revises: 0017_link_list_indexes
Create Date: 2026-12-19 16:00:00

Phase 10 (ADR-023): the overview of an account with millions of clicks counted every click on
each view, and two years of 3,400,000 clicks ran past the statement timeout. Two tables hold the
same counts, kept up to date as clicks are written and purged (`app/tracking/rollups.py`):

- `account_click_times`: clicks per account and quarter hour (UTC), for the timeline and the
  weekday-by-hour grid in any time zone;
- `account_click_values`: clicks per account, UTC day and value (referrer, country, city with its
  country, language, device type, OS, browser). NULL is a value too, so the key treats NULLs as
  equal.

Both count every link the account has, deleted ones included; the overview subtracts deleted
links' clicks when it reads them. The upgrade counts the existing clicks (the SQL below is a
frozen copy of the app's rebuild, `python -m app.cli rebuild-click-rollups`). Anonymous links'
clicks are not counted (no overview). The downgrade drops both tables; no other data changes.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0018_account_click_rollups"
down_revision: str | None = "0017_link_list_indexes"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

DIMENSIONS = ("referrer_host", "country_code", "city", "language", "device_type", "os", "browser")

COUNT_TIMES = """
INSERT INTO account_click_times (user_id, bucket_start, clicks)
SELECT l.user_id, date_bin('15 minutes', c.clicked_at, TIMESTAMPTZ '2000-01-01 00:00+00'),
       count(*)
FROM clicks c
JOIN links l ON l.id = c.link_id
WHERE l.user_id IS NOT NULL
GROUP BY 1, 2
"""

COUNT_VALUES = """
INSERT INTO account_click_values (user_id, day, dimension, value, country_code, clicks)
SELECT l.user_id, (c.clicked_at AT TIME ZONE 'UTC')::date, d.dimension, d.value, d.country_code,
       count(*)
FROM clicks c
JOIN links l ON l.id = c.link_id
CROSS JOIN LATERAL (VALUES
    ('referrer_host', c.referrer_host::text, NULL::char(2)),
    ('country_code', c.country_code::text, NULL::char(2)),
    ('city', c.city::text, c.country_code),
    ('language', c.language::text, NULL::char(2)),
    ('device_type', c.device_type::text, NULL::char(2)),
    ('os', c.os::text, NULL::char(2)),
    ('browser', c.browser::text, NULL::char(2))
) AS d (dimension, value, country_code)
WHERE l.user_id IS NOT NULL
GROUP BY 1, 2, 3, 4, 5
"""


def upgrade() -> None:
    op.create_table(
        "account_click_times",
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("bucket_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("clicks", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_account_click_times_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", "bucket_start", name=op.f("pk_account_click_times")),
    )
    op.create_table(
        "account_click_values",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("dimension", sa.String(length=20), nullable=False),
        sa.Column("value", sa.String(length=255), nullable=True),
        sa.Column("country_code", sa.CHAR(length=2), nullable=True),
        sa.Column("clicks", sa.Integer(), nullable=False),
        sa.CheckConstraint(
            "dimension IN ({})".format(", ".join(f"'{name}'" for name in DIMENSIONS)),
            name=op.f("ck_account_click_values_dimension"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_account_click_values_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_account_click_values")),
        sa.UniqueConstraint(
            "user_id",
            "day",
            "dimension",
            "value",
            "country_code",
            name="uq_account_click_values_key",
            postgresql_nulls_not_distinct=True,
        ),
    )
    op.execute(COUNT_TIMES)
    op.execute(COUNT_VALUES)


def downgrade() -> None:
    op.drop_table("account_click_values")
    op.drop_table("account_click_times")
