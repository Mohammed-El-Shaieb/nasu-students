"""One-time registration codes that prove a student's identity at sign-up.

Revision ID: 0003_registration_codes
Revises: 0002_portal_settings
Create Date: 2026-12-27
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003_registration_codes"
down_revision: Union[str, None] = "0002_portal_settings"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("students", sa.Column("registration_code_hash", sa.String(64), nullable=True))
    op.add_column(
        "students",
        sa.Column("registration_code_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "students",
        sa.Column(
            "registration_code_failures", sa.Integer(), server_default=sa.text("0"), nullable=False
        ),
    )
    op.add_column(
        "students",
        sa.Column("registration_code_retry_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("students", "registration_code_retry_at")
    op.drop_column("students", "registration_code_failures")
    op.drop_column("students", "registration_code_expires_at")
    op.drop_column("students", "registration_code_hash")
