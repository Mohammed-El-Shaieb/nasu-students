from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import and_, delete, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import require_admin, require_admin_write
from app.models import Student, User, UserSession
from app.schemas import MoveStudentsIn, StudentIn, StudentPasswordIn
from app.security import hash_password
from app.services.login_throttle import clear_account
from app.services.spreadsheets import (
    SpreadsheetError,
    commit_students,
    preview_students,
)
from app.services.student_grades import grades_by_subject

router = APIRouter(prefix="/api/admin/students", tags=["admin-students"])


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _serialize_student(student: Student, is_registered: bool) -> dict[str, object]:
    return {
        "id": student.id,
        "student_id": student.student_id,
        "full_name": student.full_name,
        "level": student.level,
        "is_registered": bool(is_registered),
        "created_at": student.created_at.isoformat() if student.created_at else None,
    }


def _is_registered(db: Session, student_id: str) -> bool:
    return (
        db.scalar(
            select(User.id).where(
                User.role == "student", User.student_id == student_id
            )
        )
        is not None
    )


def _read_upload(file: UploadFile) -> tuple[str, bytes]:
    data = file.file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    return file.filename or "", data


@router.get("")
def list_students(
    search: str = Query(default="", max_length=200),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    stmt = (
        select(Student, User.id.is_not(None).label("is_registered"))
        .outerjoin(
            User,
            and_(User.student_id == Student.student_id, User.role == "student"),
        )
        .order_by(Student.created_at.desc(), Student.id.desc())
    )
    term = search.strip()
    if term:
        pattern = f"%{_escape_like(term)}%"
        stmt = stmt.where(
            or_(
                Student.full_name.ilike(pattern, escape="\\"),
                Student.student_id.ilike(pattern, escape="\\"),
            )
        )
    rows = db.execute(stmt).all()
    return [_serialize_student(student, registered) for student, registered in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
def add_student(
    payload: StudentIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    existing = db.scalar(
        select(Student.id).where(Student.student_id == payload.student_id)
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A student with this Student ID already exists.",
        )

    student = Student(
        student_id=payload.student_id,
        full_name=payload.full_name,
        level=payload.level,
        is_authorized=True,
    )
    db.add(student)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A student with this Student ID already exists.",
        ) from None
    db.refresh(student)
    return _serialize_student(student, False)


@router.post("/move")
def move_students(
    payload: MoveStudentsIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    """Put students in another level. Their grades and retaken subjects are kept."""
    result = db.execute(
        update(Student)
        .where(Student.id.in_(payload.ids), Student.level.is_distinct_from(payload.level))
        .values(level=payload.level)
    )
    db.commit()
    return {"moved": result.rowcount}


# The level of every row that has none of its own in the file. Without it, students choose
# their level when they register.
ImportLevel = Annotated[int | None, Form(ge=1, le=4)]


@router.post("/import/preview")
def preview_students_import(
    file: UploadFile = File(...),
    level: ImportLevel = None,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    filename, data = _read_upload(file)
    try:
        return preview_students(db, filename, data, level)
    except SpreadsheetError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from None


@router.post("/import/commit")
def commit_students_import(
    file: UploadFile = File(...),
    level: ImportLevel = None,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    filename, data = _read_upload(file)
    try:
        return commit_students(db, filename, data, level)
    except SpreadsheetError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from None


@router.get("/{student_pk}/grades")
def student_grades(
    student_pk: int,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    student = db.get(Student, student_pk)
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    return grades_by_subject(db, student)


@router.put("/{student_pk}")
def update_student(
    student_pk: int,
    payload: StudentIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    student = db.get(Student, student_pk)
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if student.student_id != payload.student_id:
        duplicate = db.scalar(
            select(Student.id).where(
                Student.student_id == payload.student_id, Student.id != student_pk
            )
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A student with this Student ID already exists.",
            )

    student.student_id = payload.student_id
    student.full_name = payload.full_name
    if "level" in payload.model_fields_set:
        student.level = payload.level
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A student with this Student ID already exists.",
        ) from None
    db.refresh(student)
    return _serialize_student(student, _is_registered(db, student.student_id))


@router.put("/{student_pk}/password", status_code=status.HTTP_204_NO_CONTENT)
def set_student_password(
    student_pk: int,
    payload: StudentPasswordIn,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> Response:
    """Replace a student's password, creating the account if they never registered."""
    student = db.get(Student, student_pk)
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    password_hash = hash_password(payload.password)
    user = db.scalar(select(User).where(User.student_id == student.student_id))
    if user is None:
        db.add(User(student_id=student.student_id, password_hash=password_hash, role="student"))
    else:
        user.password_hash = password_hash
        # Whoever was signed in with the old password is signed out.
        db.execute(delete(UserSession).where(UserSession.user_id == user.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This student just registered. Please try again.",
        ) from None
    clear_account("student", student.student_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{student_pk}", status_code=status.HTTP_204_NO_CONTENT)
def delete_student(
    student_pk: int,
    _: User = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> Response:
    student = db.get(Student, student_pk)
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    db.delete(student)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
