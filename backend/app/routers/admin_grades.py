from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import require_admin, require_admin_write
from app.models import Activity, Grade, Subject, User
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
        "activity_count": int(activity_count or 0),
        "created_at": subject.created_at.isoformat() if subject.created_at else None,
    }


def _serialize_activity(activity: Activity, grades_count: int) -> dict[str, object]:
    return {
        "id": activity.id,
        "subject_id": activity.subject_id,
        "activity_name": activity.activity_name,
        "max_grade": decimal_number(activity.max_grade),
        "grades_count": int(grades_count or 0),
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


def _grades_count(db: Session, activity_id: int) -> int:
    return int(
        db.scalar(select(func.count(Grade.id)).where(Grade.activity_id == activity_id)) or 0
    )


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
    subject = Subject(subject_name=payload.subject_name)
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
    rows = db.execute(
        select(Activity, func.count(Grade.id))
        .outerjoin(Grade, Grade.activity_id == Activity.id)
        .where(Activity.subject_id == subject.id)
        .group_by(Activity.id)
        .order_by(Activity.created_at.asc(), Activity.id.asc())
    ).all()
    activities = [_serialize_activity(activity, count) for activity, count in rows]
    return {
        **_serialize_subject(subject, len(activities)),
        "activities": activities,
    }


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
    return _serialize_activity(activity, 0)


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
    return _serialize_activity(activity, _grades_count(db, activity.id))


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


async def _read_upload(file: UploadFile) -> tuple[str, bytes]:
    data = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    return file.filename or "", data


@router.post("/activities/{activity_id}/grades/preview")
async def preview_activity_grades(
    activity_id: int,
    file: UploadFile = File(...),
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    activity = _get_activity(db, activity_id)
    filename, data = await _read_upload(file)
    try:
        return preview_grades(db, activity, filename, data)
    except SpreadsheetError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from None


@router.post("/activities/{activity_id}/grades/commit")
async def commit_activity_grades(
    activity_id: int,
    file: UploadFile = File(...),
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    activity = _get_activity(db, activity_id)
    filename, data = await _read_upload(file)
    try:
        return commit_grades(db, activity, filename, data)
    except SpreadsheetError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from None
