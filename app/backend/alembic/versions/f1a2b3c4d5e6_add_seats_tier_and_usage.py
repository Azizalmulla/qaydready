"""add seats_purchased, invoice_tier to firms and create monthly_usage table

Revision ID: f1a2b3c4d5e6
Revises:
Create Date: 2026-04-24

Adds:
- firms.seats_purchased   INTEGER NOT NULL DEFAULT 1
- firms.invoice_tier      VARCHAR NOT NULL DEFAULT 'Starter'
- monthly_usage           (user_id, firm_id, year, month, invoices_used)
"""
from alembic import op
import sqlalchemy as sa


revision = "f1a2b3c4d5e6"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # --- firms table additions ---------------------------------------------
    op.execute(
        """
        ALTER TABLE firms
        ADD COLUMN IF NOT EXISTS seats_purchased INTEGER NOT NULL DEFAULT 1
        """
    )
    op.execute(
        """
        ALTER TABLE firms
        ADD COLUMN IF NOT EXISTS invoice_tier VARCHAR(64) NOT NULL DEFAULT 'Starter'
        """
    )

    # Backfill seats_purchased from legacy seats column (if present)
    op.execute(
        """
        UPDATE firms
        SET seats_purchased = COALESCE(seats, 1)
        WHERE seats_purchased = 1 AND seats IS NOT NULL AND seats > 0
        """
    )

    # --- monthly_usage table -----------------------------------------------
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS monthly_usage (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR(128) NOT NULL,
            firm_id INTEGER,
            year INTEGER NOT NULL,
            month INTEGER NOT NULL,
            invoices_used INTEGER NOT NULL DEFAULT 0,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT uq_monthly_usage_user_month UNIQUE (user_id, year, month)
        )
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_monthly_usage_firm_year_month "
        "ON monthly_usage (firm_id, year, month)"
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS monthly_usage")
    op.execute("ALTER TABLE firms DROP COLUMN IF EXISTS invoice_tier")
    op.execute("ALTER TABLE firms DROP COLUMN IF EXISTS seats_purchased")