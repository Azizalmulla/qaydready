"""add financial_statements table

Revision ID: f7a8b9c0d1e2
Revises: d4e5f6a7b8c9
Create Date: 2026-05-15
"""
from alembic import op


revision = "f7a8b9c0d1e2"
down_revision = "d4e5f6a7b8c9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS financial_statements (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR NOT NULL,
            client_id INTEGER NOT NULL,
            income_statement JSONB NOT NULL DEFAULT '{}'::jsonb,
            balance_sheet JSONB NOT NULL DEFAULT '{}'::jsonb,
            cash_flows JSONB NOT NULL DEFAULT '{}'::jsonb,
            equity JSONB NOT NULL DEFAULT '{}'::jsonb,
            notes JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NULL DEFAULT NOW()
        )
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_financial_statements_user_id "
        "ON financial_statements(user_id)"
    )
    op.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_financial_statements_client_id "
        "ON financial_statements(client_id)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_financial_statements_client_id")
    op.execute("DROP INDEX IF EXISTS ix_financial_statements_user_id")
    op.execute("DROP TABLE IF EXISTS financial_statements")