"""add xml_content column to xbrl_submissions

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-05-12
"""
from alembic import op


revision = "d4e5f6a7b8c9"
down_revision = "e5f6a7b8c9d0"  # chained after entity_info to avoid multiple-heads
_unused_orig_down = "c3d4e5f6a7b8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE xbrl_submissions "
        "ADD COLUMN IF NOT EXISTS xml_content TEXT NULL"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE xbrl_submissions DROP COLUMN IF EXISTS xml_content")