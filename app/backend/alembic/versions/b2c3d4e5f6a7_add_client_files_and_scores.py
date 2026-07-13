"""add client_files table, invoices.client_id, confidence_score, compliance_score

Revision ID: b2c3d4e5f6a7
Revises: f1a2b3c4d5e6
Create Date: 2026-04-25
"""
from alembic import op


revision = "b2c3d4e5f6a7"
down_revision = "f1a2b3c4d5e6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # --- client_files table -------------------------------------------------
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS client_files (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR NOT NULL,
            firm_id INTEGER NULL,
            name VARCHAR NOT NULL,
            notes VARCHAR NULL,
            created_at TIMESTAMPTZ NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NULL DEFAULT NOW()
        )
        """
    )
    op.execute("CREATE INDEX IF NOT EXISTS ix_client_files_user_id ON client_files(user_id)")
    op.execute("CREATE INDEX IF NOT EXISTS ix_client_files_firm_id ON client_files(firm_id)")

    # --- invoices additions -------------------------------------------------
    op.execute(
        "ALTER TABLE invoices ADD COLUMN IF NOT EXISTS client_id INTEGER NULL"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_invoices_client_id ON invoices(client_id)"
    )
    op.execute(
        "ALTER TABLE invoices ADD COLUMN IF NOT EXISTS confidence_score INTEGER NULL"
    )
    op.execute(
        "ALTER TABLE invoices ADD COLUMN IF NOT EXISTS compliance_score INTEGER NULL"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE invoices DROP COLUMN IF EXISTS compliance_score")
    op.execute("ALTER TABLE invoices DROP COLUMN IF EXISTS confidence_score")
    op.execute("DROP INDEX IF EXISTS ix_invoices_client_id")
    op.execute("ALTER TABLE invoices DROP COLUMN IF EXISTS client_id")
    op.execute("DROP INDEX IF EXISTS ix_client_files_firm_id")
    op.execute("DROP INDEX IF EXISTS ix_client_files_user_id")
    op.execute("DROP TABLE IF EXISTS client_files")