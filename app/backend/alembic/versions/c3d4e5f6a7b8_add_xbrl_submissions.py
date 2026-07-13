"""add xbrl_submissions table

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-05-10
"""
from alembic import op


revision = "c3d4e5f6a7b8"
down_revision = "b2c3d4e5f6a7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS xbrl_submissions (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR NOT NULL,
            client_id INTEGER NOT NULL,
            filename VARCHAR NOT NULL,
            fiscal_year_start VARCHAR NULL,
            fiscal_year_end VARCHAR NULL,
            readiness_score INTEGER NOT NULL DEFAULT 0,
            generated_at TIMESTAMPTZ NULL DEFAULT NOW()
        )
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_xbrl_submissions_user_id "
        "ON xbrl_submissions(user_id)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_xbrl_submissions_client_id "
        "ON xbrl_submissions(client_id)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_xbrl_submissions_client_id")
    op.execute("DROP INDEX IF EXISTS ix_xbrl_submissions_user_id")
    op.execute("DROP TABLE IF EXISTS xbrl_submissions")