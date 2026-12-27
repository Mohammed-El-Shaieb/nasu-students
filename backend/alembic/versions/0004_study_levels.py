"""Study levels for students and subjects, and students who retake a subject.

Revision ID: 0004_study_levels
Revises: 0003_registration_codes
Create Date: 2026-12-27
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004_study_levels"
down_revision: Union[str, None] = "0003_registration_codes"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("students", sa.Column("level", sa.SmallInteger(), nullable=True))
    # Everyone on the site before levels existed is in Level 2, and so are their subjects.
    op.execute("UPDATE students SET level = 2")
    op.create_check_constraint("ck_students_level", "students", "level BETWEEN 1 AND 4")

    # The default also lets the version of the app without levels keep creating subjects.
    op.add_column(
        "subjects",
        sa.Column("level", sa.SmallInteger(), server_default=sa.text("2"), nullable=False),
    )
    op.create_check_constraint("ck_subjects_level", "subjects", "level BETWEEN 1 AND 4")

    op.create_table(
        "subject_retakers",
        sa.Column("subject_id", sa.Integer(), nullable=False),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["subject_id"], ["subjects.id"], ondelete="CASCADE", name="fk_subject_retakers_subject_id"
        ),
        sa.ForeignKeyConstraint(
            ["student_id"], ["students.id"], ondelete="CASCADE", name="fk_subject_retakers_student_id"
        ),
        sa.PrimaryKeyConstraint("subject_id", "student_id", name="pk_subject_retakers"),
    )
    op.create_index("ix_subject_retakers_student_id", "subject_retakers", ["student_id"])


def downgrade() -> None:
    op.drop_table("subject_retakers")
    op.drop_column("subjects", "level")
    op.drop_column("students", "level")
