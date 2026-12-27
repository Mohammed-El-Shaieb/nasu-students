from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_student
from app.models import Activity, Grade, Subject, User
from app.validators import decimal_number

router = APIRouter(prefix="/api/student", tags=["student"])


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
            {
                "id": activity.id,
                "activity_name": activity.activity_name,
                "max_grade": decimal_number(activity.max_grade),
                "grade": decimal_number(grade) if grade is not None else None,
            }
            for activity, grade in rows
        ],
    }
