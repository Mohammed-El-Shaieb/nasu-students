from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_student
from app.models import Activity, Grade, Subject, User
from app.validators import decimal_number

router = APIRouter(prefix="/api/student", tags=["student"])


def _serialize_activity(activity: Activity, grade: Decimal | None) -> dict[str, object]:
    return {
        "id": activity.id,
        "activity_name": activity.activity_name,
        "max_grade": decimal_number(activity.max_grade),
        "grade": decimal_number(grade) if grade is not None else None,
    }


@router.get("/subjects")
def my_subjects(
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    rows = db.execute(
        select(Subject, func.count(Activity.id))
        .outerjoin(Activity, Activity.subject_id == Subject.id)
        .group_by(Subject.id)
        .order_by(Subject.created_at.asc(), Subject.id.asc())
    ).all()
    return [
        {
            "id": subject.id,
            "subject_name": subject.subject_name,
            "activity_count": int(count or 0),
        }
        for subject, count in rows
    ]


@router.get("/grades")
def my_grades(
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    """Every subject with its activities and the signed-in student's own grades."""
    subjects = db.scalars(
        select(Subject).order_by(Subject.created_at.asc(), Subject.id.asc())
    ).all()
    # Only ever return grades belonging to the authenticated student.
    rows = db.execute(
        select(Activity, Grade.grade)
        .outerjoin(
            Grade,
            and_(Grade.activity_id == Activity.id, Grade.student_id == user.student_id),
        )
        .order_by(Activity.created_at.asc(), Activity.id.asc())
    ).all()

    activities: dict[int, list[dict[str, object]]] = {subject.id: [] for subject in subjects}
    for activity, grade in rows:
        if activity.subject_id in activities:
            activities[activity.subject_id].append(_serialize_activity(activity, grade))
    return [
        {
            "id": subject.id,
            "subject_name": subject.subject_name,
            "activities": activities[subject.id],
        }
        for subject in subjects
    ]


@router.get("/subjects/{subject_id}")
def my_subject(
    subject_id: int,
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")

    # Only ever return grades belonging to the authenticated student.
    rows = db.execute(
        select(Activity, Grade.grade)
        .outerjoin(
            Grade,
            and_(Grade.activity_id == Activity.id, Grade.student_id == user.student_id),
        )
        .where(Activity.subject_id == subject.id)
        .order_by(Activity.created_at.asc(), Activity.id.asc())
    ).all()

    return {
        "id": subject.id,
        "subject_name": subject.subject_name,
        "activities": [
            _serialize_activity(activity, grade)
            for activity, grade in rows
        ],
    }
