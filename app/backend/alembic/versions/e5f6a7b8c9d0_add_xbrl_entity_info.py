"""add xbrl_entity_info table

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-05-12
"""
from alembic import op


revision = "e5f6a7b8c9d0"
down_revision = "57d6085610d1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS xbrl_entity_info (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR NOT NULL,
            client_id INTEGER NOT NULL,
            reporting_entity_name VARCHAR NULL,
            commercial_registration_number VARCHAR NULL,
            fiscal_year_start_date VARCHAR NULL,
            fiscal_year_end_date VARCHAR NULL,
            audit_firm_name VARCHAR NULL,
            auditor_name VARCHAR NULL,
            created_at TIMESTAMPTZ NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NULL DEFAULT NOW()
        )
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_xbrl_entity_info_user_id "
        "ON xbrl_entity_info(user_id)"
    )
    op.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_xbrl_entity_info_client_id "
        "ON xbrl_entity_info(client_id)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_xbrl_entity_info_client_id")
    op.execute("DROP INDEX IF EXISTS ix_xbrl_entity_info_user_id")
    op.execute("DROP TABLE IF EXISTS xbrl_entity_info")