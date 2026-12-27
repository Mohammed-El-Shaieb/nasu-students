from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin_write
from app.models import Student, User
from app.schemas import RegistrationCodesIn
from app.services.registration_codes import code_status, issue_code

router = APIRouter(prefix="/api/admin/students", tags=["admin-students"])


def _serialize_code(student: Student, code: str) -> dict[str, object]:
    return {
        "id": student.id,
        "student_id": student.student_id,
        "full_name": student.full_name,
        "code": code,
        "expires_at": student.registration_code_expires_at.isoformat(),
    }


@router.post("/registration-codes")
def create_registration_codes(
    payload: RegistrationCodesIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Issue codes to every unregistered student. This is the only time they are readable."""
    students = db.scalars(
        select(Student)
        .where(~select(User.id).where(User.student_id == Student.student_id).exists())
        .order_by(Student.full_name, Student.id)
        .with_for_update()
    ).all()
    codes = [
        _serialize_code(student, issue_code(student))
        for student in students
        if payload.replace_active or code_status(student) != "active"
    ]
    db.commit()
    return {"codes": codes, "skipped_active": len(students) - len(codes)}


@router.post("/{student_pk}/registration-code")
def create_registration_code(
    student_pk: int,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Issue one student a new code, replacing any earlier one."""
    student = db.get(Student, student_pk, with_for_update=True)
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    if db.scalar(select(User.id).where(User.student_id == student.student_id)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This student is already registered and does not need a code.",
        )
    code = issue_code(student)
    db.commit()
    return _serialize_code(student, code)
