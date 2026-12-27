from decimal import Decimal

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.models import Activity, Grade, Student, Subject, SubjectRetaker
from app.validators import decimal_number


def serialize_activity(activity: Activity, grade: Decimal | None) -> dict[str, object]:
    return {
        "id": activity.id,
        "activity_name": activity.activity_name,
        "max_grade": decimal_number(activity.max_grade),
        "grade": decimal_number(grade) if grade is not None else None,
    }


def grades_by_subject(db: Session, student: Student) -> list[dict[str, object]]:
    """The subjects this one student sees, with their activities and the student's grades.

    `current` subjects are those of the student's level and the ones they are retaking. Any
    other subject is listed only for the grades the student already has in it, so activities
    added there later for other students don't appear.
    """
    subjects = db.scalars(
        select(Subject).order_by(Subject.created_at.asc(), Subject.id.asc())
    ).all()
    retaken = set(
        db.scalars(
            select(SubjectRetaker.subject_id).where(SubjectRetaker.student_id == student.id)
        )
    )
    rows = db.execute(
        select(Activity, Grade.grade)
        .outerjoin(
            Grade,
            and_(Grade.activity_id == Activity.id, Grade.student_id == student.student_id),
        )
        .order_by(Activity.created_at.asc(), Activity.id.asc())
    ).all()

    activities: dict[int, list[tuple[Activity, Decimal | None]]] = {s.id: [] for s in subjects}
    for activity, grade in rows:
        if activity.subject_id in activities:
            activities[activity.subject_id].append((activity, grade))

    result = []
    for subject in subjects:
        retaking = subject.level != student.level and subject.id in retaken
        current = subject.level == student.level or retaking
        shown = [
            serialize_activity(activity, grade)
            for activity, grade in activities[subject.id]
            if current or grade is not None
        ]
        if current or shown:
            result.append(
                {
                    "id": subject.id,
                    "subject_name": subject.subject_name,
                    "level": subject.level,
                    "current": current,
                    "retaking": retaking,
                    "activities": shown,
                }
            )
    return result
