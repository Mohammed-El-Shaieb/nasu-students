"""One-time codes that prove who a student is when they register.

The administrator hands each student a code. Only its SHA-256 hash is stored, which is
enough because codes are random (about 59 bits) rather than chosen by a person.
"""

import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Student
from app.security import hash_token

# No look-alike characters (0/O, 1/I/L), so a code can be read out or written down.
CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CODE_GROUPS = 3
CODE_GROUP_LENGTH = 4

MAX_FAILURES = 10
RETRY_AFTER = timedelta(minutes=15)

_SEPARATORS = re.compile(r"[\s\-]+")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _hash_code(code: str) -> str:
    """Hash a code, ignoring case, spaces, and dashes."""
    return hash_token(_SEPARATORS.sub("", code).upper())


def issue_code(student: Student) -> str:
    """Give the student a new code, replacing any earlier one. The caller commits."""
    code = "-".join(
        "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_GROUP_LENGTH))
        for _ in range(CODE_GROUPS)
    )
    clear_code(student)
    student.registration_code_hash = _hash_code(code)
    student.registration_code_expires_at = _now() + timedelta(days=settings.registration_code_days)
    return code


def clear_code(student: Student) -> None:
    student.registration_code_hash = None
    student.registration_code_expires_at = None
    student.registration_code_failures = 0
    student.registration_code_retry_at = None


def code_status(student: Student) -> str:
    if student.registration_code_hash is None or student.registration_code_expires_at is None:
        return "none"
    return "active" if student.registration_code_expires_at > _now() else "expired"


def invalid_code_error() -> HTTPException:
    """The same answer for an unknown Student ID and a wrong code, so neither is confirmed."""
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=(
            "This Student ID and registration code are not authorized to register. "
            "Check both, or ask your class administrator for a new code."
        ),
    )


def check_code(db: Session, student: Student, code: str) -> None:
    """Raise unless the code is the student's current one.

    The student row must be locked by the caller, so parallel guesses are counted one by one.
    Too many failures pause the code instead of cancelling it: otherwise anyone who knows a
    Student ID could force the administrator to issue a new code.
    """
    if student.registration_code_hash is None:
        raise invalid_code_error()

    now = _now()
    retry_at = student.registration_code_retry_at
    if retry_at is not None:
        if retry_at > now:
            seconds = int((retry_at - now).total_seconds()) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    "Too many incorrect registration codes. Try again in "
                    f"{-(-seconds // 60)} minute(s)."
                ),
                headers={"Retry-After": str(seconds)},
            )
        student.registration_code_failures = 0
        student.registration_code_retry_at = None

    if not secrets.compare_digest(student.registration_code_hash, _hash_code(code)):
        student.registration_code_failures += 1
        if student.registration_code_failures >= MAX_FAILURES:
            student.registration_code_retry_at = now + RETRY_AFTER
        db.commit()
        raise invalid_code_error()

    if code_status(student) != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This registration code has expired. Ask your class administrator for a new one.",
        )
