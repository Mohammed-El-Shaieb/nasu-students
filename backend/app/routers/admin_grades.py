from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import require_admin, require_admin_write
from app.models import Activity, Grade, Student, Subject, SubjectRetaker, User
from app.schemas import ActivityCreateIn, ActivityUpdateIn, SubjectIn
from app.services.spreadsheets import (
    SpreadsheetError,
    commit_grades,
    preview_grades,
)
from app.validators import decimal_number, decimal_text

router = APIRouter(prefix="/api/admin", tags=["admin-grades"])


def _serialize_subject(subject: Subject, activity_count: int) -> dict[str, object]:
    return {
        "id": subject.id,
        "subject_name": subject.subject_name,
        "level": subject.level,
        "activity_count": int(activity_count or 0),
        "created_at": subject.created_at.isoformat() if subject.created_at else None,
    }


def _serialize_activity(activity: Activity, grades_count: int, past_grades_count: int) -> dict[str, object]:
    return {
        "id": activity.id,
        "subject_id": activity.subject_id,
        "activity_name": activity.activity_name,
        "max_grade": decimal_number(activity.max_grade),
        "grades_count": int(grades_count or 0),
        # Kept for students who took the subject before and are now in another level.
        "past_grades_count": int(past_grades_count or 0),
        "created_at": activity.created_at.isoformat() if activity.created_at else None,
    }


def _get_subject(db: Session, subject_id: int) -> Subject:
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")
    return subject


def _get_activity(db: Session, activity_id: int) -> Activity:
    activity = db.get(Activity, activity_id)
    if activity is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Activity not found.")
    return activity


def _subject_name_taken(db: Session, name: str, exclude_id: int | None = None) -> bool:
    stmt = select(Subject.id).where(func.lower(Subject.subject_name) == name.lower())
    if exclude_id is not None:
        stmt = stmt.where(Subject.id != exclude_id)
    return db.scalar(stmt) is not None


def _activity_name_taken(
    db: Session, subject_id: int, name: str, exclude_id: int | None = None
) -> bool:
    stmt = select(Activity.id).where(
        Activity.subject_id == subject_id,
        func.lower(Activity.activity_name) == name.lower(),
    )
    if exclude_id is not None:
        stmt = stmt.where(Activity.id != exclude_id)
    return db.scalar(stmt) is not None


def _activities_with_counts(db: Session, subject: Subject) -> list[dict[str, object]]:
    retakers = select(SubjectRetaker.student_id).where(SubjectRetaker.subject_id == subject.id)
    takes_it_now = or_(
        Student.level == subject.level, Student.level.is_(None), Student.id.in_(retakers)
    )
    rows = db.execute(
        select(
            Activity,
            func.count(Grade.id).filter(takes_it_now),
            func.count(Grade.id).filter(~func.coalesce(takes_it_now, False)),
        )
        .outerjoin(Grade, Grade.activity_id == Activity.id)
        .outerjoin(Student, Student.student_id == Grade.student_id)
        .where(Activity.subject_id == subject.id)
        .group_by(Activity.id)
        .order_by(Activity.created_at.asc(), Activity.id.asc())
    ).all()
    return [_serialize_activity(activity, now, past) for activity, now, past in rows]


# ---------------------------------------------------------------------------
# Subjects
# ---------------------------------------------------------------------------


@router.get("/subjects")
def list_subjects(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    rows = db.execute(
        select(Subject, func.count(Activity.id))
        .outerjoin(Activity, Activity.subject_id == Subject.id)
        .group_by(Subject.id)
        .order_by(Subject.created_at.asc(), Subject.id.asc())
    ).all()
    return [_serialize_subject(subject, count) for subject, count in rows]


@router.post("/subjects", status_code=status.HTTP_201_CREATED)
def create_subject(
    payload: SubjectIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    if _subject_name_taken(db, payload.subject_name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A subject with this name already exists.",
        )
    if payload.level is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Choose a level."
        )
    subject = Subject(subject_name=payload.subject_name, level=payload.level)
    db.add(subject)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A subject with this name already exists.",
        ) from None
    db.refresh(subject)
    return _serialize_subject(subject, 0)


@router.get("/subjects/{subject_id}")
def get_subject(
    subject_id: int,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    subject = _get_subject(db, subject_id)
    activities = _activities_with_counts(db, subject)
    retakers = db.scalars(
        select(Student)
        .join(SubjectRetaker, SubjectRetaker.student_id == Student.id)
        .where(
            SubjectRetaker.subject_id == subject.id,
            Student.level.is_distinct_from(subject.level),
        )
        .order_by(Student.full_name, Student.id)
    ).all()
    return {
        **_serialize_subject(subject, len(activities)),
        "activities": activities,
        "students_count": db.scalar(
            select(func.count(Student.id)).where(Student.level == subject.level)
        ),
        "retaker_ids": [student.id for student in retakers],
    }


@router.put(
    "/subjects/{subject_id}/retakers/{student_pk}", status_code=status.HTTP_204_NO_CONTENT
)
def add_retaker(
    subject_id: int,
    student_pk: int,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> Response:
    """Let a student from another level take this subject next to their own subjects."""
    subject = _get_subject(db, subject_id)
    if db.get(Student, student_pk) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    db.execute(
        insert(SubjectRetaker)
        .values(subject_id=subject.id, student_id=student_pk)
        .on_conflict_do_nothing()
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/subjects/{subject_id}/retakers/{student_pk}", status_code=status.HTTP_204_NO_CONTENT
)
def remove_retaker(
    subject_id: int,
    student_pk: int,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> Response:
    """Stop showing this subject as retaken. Grades the student has in it are kept."""
    db.execute(
        delete(SubjectRetaker).where(
            SubjectRetaker.subject_id == subject_id, SubjectRetaker.student_id == student_pk
        )
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/subjects/{subject_id}")
def update_subject(
    subject_id: int,
    payload: SubjectIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    subject = _get_subject(db, subject_id)
    if _subject_name_taken(db, payload.subject_name, exclude_id=subject_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A subject with this name already exists.",
        )
    subject.subject_name = payload.subject_name
    if payload.level is not None:
        subject.level = payload.level
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A subject with this name already exists.",
        ) from None
    db.refresh(subject)
    activity_count = int(
        db.scalar(
            select(func.count(Activity.id)).where(Activity.subject_id == subject.id)
        )
        or 0
    )
    return _serialize_subject(subject, activity_count)


@router.delete("/subjects/{subject_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_subject(
    subject_id: int,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> Response:
    subject = _get_subject(db, subject_id)
    db.delete(subject)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Activities
# ---------------------------------------------------------------------------


@router.post("/subjects/{subject_id}/activities", status_code=status.HTTP_201_CREATED)
def create_activity(
    subject_id: int,
    payload: ActivityCreateIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    subject = _get_subject(db, subject_id)
    if _activity_name_taken(db, subject.id, payload.activity_name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An activity with this name already exists in this subject.",
        )
    activity = Activity(
        subject_id=subject.id,
        activity_name=payload.activity_name,
        max_grade=payload.max_grade,
    )
    db.add(activity)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An activity with this name already exists in this subject.",
        ) from None
    db.refresh(activity)
    return _serialize_activity(activity, 0, 0)


@router.put("/activities/{activity_id}")
def update_activity(
    activity_id: int,
    payload: ActivityUpdateIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    activity = _get_activity(db, activity_id)

    if payload.activity_name is not None:
        if _activity_name_taken(
            db, activity.subject_id, payload.activity_name, exclude_id=activity.id
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An activity with this name already exists in this subject.",
            )
        activity.activity_name = payload.activity_name

    if payload.max_grade is not None:
        highest = db.scalar(
            select(func.max(Grade.grade)).where(Grade.activity_id == activity.id)
        )
        if highest is not None and payload.max_grade < highest:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "Maximum grade cannot be lower than the highest grade already "
                    f"uploaded ({decimal_text(highest)})."
                ),
            )
        activity.max_grade = payload.max_grade

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An activity with this name already exists in this subject.",
        ) from None
    db.refresh(activity)
    subject = _get_subject(db, activity.subject_id)
    return next(
        item for item in _activities_with_counts(db, subject) if item["id"] == activity.id
    )


@router.delete("/activities/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_activity(
    activity_id: int,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> Response:
    activity = _get_activity(db, activity_id)
    db.delete(activity)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Grade uploads
# ---------------------------------------------------------------------------


def _read_upload(file: UploadFile) -> tuple[str, bytes]:
    data = file.file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    return file.filename or "", data


@router.post("/activities/{activity_id}/grades/preview")
def preview_activity_grades(
    activity_id: int,
    file: UploadFile = File(...),
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    activity = _get_activity(db, activity_id)
    filename, data = _read_upload(file)
    try:
        return preview_grades(db, activity, filename, data)
    except SpreadsheetError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from None


@router.post("/activities/{activity_id}/grades/commit")
def commit_activity_grades(
    activity_id: int,
    file: UploadFile = File(...),
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    activity = _get_activity(db, activity_id)
    filename, data = _read_upload(file)
    try:
        return commit_grades(db, activity, filename, data)
    except SpreadsheetError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from None
