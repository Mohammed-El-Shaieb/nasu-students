"""Portal access switches for student login and registration.

Revision ID: 0002_portal_settings
Revises: 0001_initial
Create Date: 2026-12-27
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0002_portal_settings"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "portal_settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "student_login_enabled",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
        sa.Column(
            "student_registration_enabled",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("id = 1", name="ck_portal_settings_singleton"),
        sa.PrimaryKeyConstraint("id", name="pk_portal_settings"),
    )
    op.execute(
        "INSERT INTO portal_settings (id, student_login_enabled, student_registration_enabled) "
        "VALUES (1, true, true)"
    )


def downgrade() -> None:
    op.drop_table("portal_settings")
