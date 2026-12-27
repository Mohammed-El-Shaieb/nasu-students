from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Numeric,
    SmallInteger,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Student(Base):
    __tablename__ = "students"
    __table_args__ = (
        UniqueConstraint("student_id", name="uq_students_student_id"),
        CheckConstraint("level BETWEEN 1 AND 4", name="ck_students_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[str] = mapped_column(String(50), nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    # Empty until an administrator sets it or the student chooses it when registering.
    level: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    is_authorized: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    # Migration 0003 also left unused registration_code_* columns on this table.

    user: Mapped["User | None"] = relationship(
        back_populates="student", cascade="all, delete-orphan", passive_deletes=True
    )


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        UniqueConstraint("student_id", name="uq_users_student_id"),
        UniqueConstraint("username", name="uq_users_username"),
        CheckConstraint(
            "(role = 'student' AND student_id IS NOT NULL AND username IS NULL) OR "
            "(role = 'admin' AND username IS NOT NULL AND student_id IS NULL)",
            name="ck_users_role_fields",
        ),
        CheckConstraint("role IN ('student', 'admin')", name="ck_users_role"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[str | None] = mapped_column(
        String(50),
        ForeignKey("students.student_id", ondelete="CASCADE", onupdate="CASCADE", name="fk_users_student_id"),
        nullable=True,
    )
    username: Mapped[str | None] = mapped_column(String(80), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )

    student: Mapped["Student | None"] = relationship(back_populates="user")
    sessions: Mapped[list["UserSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class Subject(Base):
    __tablename__ = "subjects"
    __table_args__ = (
        UniqueConstraint("subject_name", name="uq_subjects_subject_name"),
        CheckConstraint("level BETWEEN 1 AND 4", name="ck_subjects_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    subject_name: Mapped[str] = mapped_column(String(120), nullable=False)
    level: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="2")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )

    activities: Mapped[list["Activity"]] = relationship(
        back_populates="subject", cascade="all, delete-orphan", passive_deletes=True
    )


class SubjectRetaker(Base):
    """A student from another level who takes this subject again."""

    __tablename__ = "subject_retakers"

    subject_id: Mapped[int] = mapped_column(
        ForeignKey("subjects.id", ondelete="CASCADE", name="fk_subject_retakers_subject_id"),
        primary_key=True,
    )
    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE", name="fk_subject_retakers_student_id"),
        primary_key=True,
        index=True,
    )


class Activity(Base):
    __tablename__ = "activities"
    __table_args__ = (
        UniqueConstraint("subject_id", "activity_name", name="uq_activities_subject_name"),
        CheckConstraint("max_grade > 0", name="ck_activities_max_grade_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    subject_id: Mapped[int] = mapped_column(
        ForeignKey("subjects.id", ondelete="CASCADE", name="fk_activities_subject_id"),
        nullable=False,
        index=True,
    )
    activity_name: Mapped[str] = mapped_column(String(120), nullable=False)
    max_grade: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )

    subject: Mapped["Subject"] = relationship(back_populates="activities")
    grades: Mapped[list["Grade"]] = relationship(
        back_populates="activity", cascade="all, delete-orphan", passive_deletes=True
    )


class Grade(Base):
    __tablename__ = "grades"
    __table_args__ = (
        UniqueConstraint("student_id", "activity_id", name="uq_grades_student_activity"),
        CheckConstraint("grade >= 0", name="ck_grades_grade_nonnegative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[str] = mapped_column(
        String(50),
        ForeignKey("students.student_id", ondelete="CASCADE", onupdate="CASCADE", name="fk_grades_student_id"),
        nullable=False,
        index=True,
    )
    activity_id: Mapped[int] = mapped_column(
        ForeignKey("activities.id", ondelete="CASCADE", name="fk_grades_activity_id"),
        nullable=False,
        index=True,
    )
    grade: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )

    activity: Mapped["Activity"] = relationship(back_populates="grades")


class PortalSetting(Base):
    """Singleton row (id = 1) holding global student-access switches."""

    __tablename__ = "portal_settings"
    __table_args__ = (CheckConstraint("id = 1", name="ck_portal_settings_singleton"),)

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    student_login_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    student_registration_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=utcnow,
    )


class UserSession(Base):
    __tablename__ = "user_sessions"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_user_sessions_token_hash"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    csrf_token: Mapped[str] = mapped_column(String(64), nullable=False)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE", name="fk_user_sessions_user_id"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    user: Mapped["User"] = relationship(back_populates="sessions")
