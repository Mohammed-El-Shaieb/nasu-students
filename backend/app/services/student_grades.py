from decimal import Decimal

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.models import Activity, Grade, Subject
from app.validators import decimal_number


def serialize_activity(activity: Activity, grade: Decimal | None) -> dict[str, object]:
    return {
        "id": activity.id,
        "activity_name": activity.activity_name,
        "max_grade": decimal_number(activity.max_grade),
        "grade": decimal_number(grade) if grade is not None else None,
    }


def grades_by_subject(db: Session, student_id: str) -> list[dict[str, object]]:
    """Every subject with its activities and the grades of this one student."""
    subjects = db.scalars(
        select(Subject).order_by(Subject.created_at.asc(), Subject.id.asc())
    ).all()
    rows = db.execute(
        select(Activity, Grade.grade)
        .outerjoin(
            Grade,
            and_(Grade.activity_id == Activity.id, Grade.student_id == student_id),
        )
        .order_by(Activity.created_at.asc(), Activity.id.asc())
    ).all()

    activities: dict[int, list[dict[str, object]]] = {subject.id: [] for subject in subjects}
    for activity, grade in rows:
        if activity.subject_id in activities:
            activities[activity.subject_id].append(serialize_activity(activity, grade))
    return [
        {
            "id": subject.id,
            "subject_name": subject.subject_name,
            "activities": activities[subject.id],
        }
        for subject in subjects
    ]
