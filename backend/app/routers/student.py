from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_student
from app.models import Student, User
from app.services.student_grades import grades_by_subject

router = APIRouter(prefix="/api/student", tags=["student"])


def _own_grades(user: User, db: Session) -> list[dict[str, object]]:
    # Only ever return grades belonging to the authenticated student.
    student = db.scalar(select(Student).where(Student.student_id == user.student_id))
    return grades_by_subject(db, student) if student is not None else []


@router.get("/subjects")
def my_subjects(
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    return [
        {
            "id": subject["id"],
            "subject_name": subject["subject_name"],
            "activity_count": len(subject["activities"]),
        }
        for subject in _own_grades(user, db)
    ]


@router.get("/grades")
def my_grades(
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    return _own_grades(user, db)


@router.get("/subjects/{subject_id}")
def my_subject(
    subject_id: int,
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    for subject in _own_grades(user, db):
        if subject["id"] == subject_id:
            return {key: subject[key] for key in ("id", "subject_name", "activities")}
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")
