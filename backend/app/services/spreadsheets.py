"""Excel/CSV parsing and import logic for students and grades."""

from __future__ import annotations

import os
import re
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from io import BytesIO

import pandas as pd
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Activity, Grade, Student, Subject, SubjectRetaker
from app.validators import (
    STUDENT_ID_PATTERN,
    TWO_PLACES,
    clean_text,
    decimal_number,
    decimal_text,
    normalize_full_name,
    parse_level,
    validate_student_id,
)

MAX_ROWS = 5000
ALLOWED_EXTENSIONS = {".xlsx", ".xls", ".csv"}

_GRADE_PATTERN = re.compile(r"^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$")

_STUDENT_COLUMNS = {
    "student_id": ("Student ID", ("student id", "studentid", "id")),
    "full_name": ("Full Name", ("full name", "fullname", "name")),
    "level": ("Level", ("level", "study level")),
}
_STUDENT_OPTIONAL_COLUMNS = frozenset({"level"})

_GRADE_COLUMNS = {
    "student_id": ("Student ID", ("student id", "studentid", "id")),
    "full_name": ("Full Name", ("full name", "fullname", "name")),
    "grade": ("Grade", ("grade", "mark", "score")),
}
# Grades are matched by Student ID only; the name is just shown in the preview.
_GRADE_OPTIONAL_COLUMNS = frozenset({"full_name"})


class SpreadsheetError(ValueError):
    """Raised when an uploaded spreadsheet cannot be read at all."""


def _normalize_header(value: object) -> str:
    text = str(value or "").strip().lower()
    return re.sub(r"[\s_\-]+", " ", text).strip()


def _read_table(
    filename: str | None,
    data: bytes,
    columns_spec: dict[str, tuple[str, tuple[str, ...]]],
    optional: frozenset[str] = frozenset(),
) -> list[dict[str, object]]:
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise SpreadsheetError(
            "Unsupported file type. Please upload an .xlsx, .xls, or .csv file."
        )
    if not data:
        raise SpreadsheetError("The uploaded file is empty.")
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise SpreadsheetError(
            f"The file is too large. The maximum size is {settings.max_upload_mb} MB."
        )

    try:
        if ext == ".csv":
            try:
                df = pd.read_csv(
                    BytesIO(data),
                    dtype=str,
                    keep_default_na=False,
                    encoding="utf-8-sig",
                    sep=None,
                    engine="python",
                )
            except UnicodeDecodeError:
                df = pd.read_csv(
                    BytesIO(data),
                    dtype=str,
                    keep_default_na=False,
                    encoding="latin-1",
                    sep=None,
                    engine="python",
                )
        elif ext == ".xlsx":
            df = pd.read_excel(
                BytesIO(data), dtype=str, keep_default_na=False, engine="openpyxl"
            )
        else:  # .xls
            df = pd.read_excel(
                BytesIO(data), dtype=str, keep_default_na=False, engine="xlrd"
            )
    except SpreadsheetError:
        raise
    except Exception as exc:
        raise SpreadsheetError(
            "Could not read this file. Make sure it is a valid .xlsx, .xls, or .csv file "
            "with a single header row."
        ) from exc

    if df is None or df.shape[1] == 0:
        raise SpreadsheetError("The file does not contain any columns.")

    df = df.reset_index(drop=True)

    # Map the columns we need, tolerating case, spacing, and common header aliases.
    lookup: dict[str, int] = {}
    for index, column in enumerate(df.columns):
        key = _normalize_header(column)
        if key and key not in lookup:
            lookup[key] = index

    selected: dict[str, int] = {}
    missing: list[str] = []
    for field, (display, aliases) in columns_spec.items():
        for alias in aliases:
            if alias in lookup:
                selected[field] = lookup[alias]
                break
        else:
            if field not in optional:
                missing.append(display)

    if missing:
        expected = " | ".join(
            f"{display} (optional)" if field in optional else display
            for field, (display, _) in columns_spec.items()
        )
        raise SpreadsheetError(
            f"Missing required column(s): {', '.join(missing)}. "
            f"Expected columns: {expected}."
        )

    rows: list[dict[str, object]] = []
    for index in range(len(df)):
        values = {
            field: clean_text(df.iat[index, column_index])
            for field, column_index in selected.items()
        }
        if not any(values.values()):
            continue
        rows.append({"row_number": index + 2, **values})

    if not rows:
        raise SpreadsheetError("The file does not contain any data rows.")
    if len(rows) > MAX_ROWS:
        raise SpreadsheetError(
            f"The file has too many rows ({len(rows)}). The maximum is {MAX_ROWS} rows per upload."
        )
    return rows


# ---------------------------------------------------------------------------
# Students import
# ---------------------------------------------------------------------------


def _build_student_rows(
    db: Session, filename: str | None, data: bytes, level: int | None
) -> tuple[list[dict[str, object]], dict[str, int]]:
    raw_rows = _read_table(filename, data, _STUDENT_COLUMNS, _STUDENT_OPTIONAL_COLUMNS)

    existing_ids = set(db.scalars(select(Student.student_id)).all())
    first_seen: dict[str, int] = {}
    rows: list[dict[str, object]] = []
    counts = {"new": 0, "existing": 0, "invalid": 0}

    for raw in raw_rows:
        row_number = int(raw["row_number"])
        raw_id = str(raw["student_id"])
        raw_name = str(raw["full_name"])
        raw_level = str(raw.get("level", ""))
        row: dict[str, object] = {
            "row_number": row_number,
            "student_id": raw_id,
            "full_name": raw_name,
            "level": level,
            "status": "invalid",
            "reason": None,
        }

        if not raw_id:
            row["reason"] = "Student ID is missing."
        elif raw_id in first_seen:
            row["reason"] = (
                f"Duplicate Student ID in this file (first appears on row {first_seen[raw_id]})."
            )
        else:
            first_seen[raw_id] = row_number
            try:
                student_id = validate_student_id(raw_id)
            except ValueError as exc:
                row["reason"] = str(exc)
            else:
                row["student_id"] = student_id
                if student_id in existing_ids:
                    row["status"] = "existing"
                    row["reason"] = "Already exists in the students list. It will be skipped."
                else:
                    full_name = normalize_full_name(raw_name)
                    if not full_name:
                        row["reason"] = "Full name is missing."
                    elif len(full_name) > 200:
                        row["reason"] = "Full name must be 200 characters or fewer."
                    else:
                        row["full_name"] = full_name
                        try:
                            if raw_level:
                                row["level"] = parse_level(raw_level)
                        except ValueError as exc:
                            row["level"] = None
                            row["reason"] = str(exc)
                        else:
                            row["status"] = "new"

        counts[str(row["status"])] += 1
        rows.append(row)

    summary = {"total": len(rows), "new": counts["new"], "existing": counts["existing"], "invalid": counts["invalid"]}
    return rows, summary


def preview_students(
    db: Session, filename: str | None, data: bytes, level: int | None = None
) -> dict[str, object]:
    rows, summary = _build_student_rows(db, filename, data, level)
    return {"rows": rows, "summary": summary}


def commit_students(
    db: Session, filename: str | None, data: bytes, level: int | None = None
) -> dict[str, object]:
    rows, summary = _build_student_rows(db, filename, data, level)

    imported = 0
    for row in rows:
        if row["status"] != "new":
            continue
        result = db.execute(
            pg_insert(Student)
            .values(
                student_id=row["student_id"],
                full_name=row["full_name"],
                level=row["level"],
                is_authorized=True,
            )
            .on_conflict_do_nothing(index_elements=["student_id"])
            .returning(Student.id)
        )
        if result.first() is not None:
            imported += 1
    db.commit()

    skipped_existing = summary["existing"] + (summary["new"] - imported)
    return {
        "total": summary["total"],
        "imported": imported,
        "skipped_existing": skipped_existing,
        "invalid": summary["invalid"],
        "rows": rows,
    }


# ---------------------------------------------------------------------------
# Grades import
# ---------------------------------------------------------------------------


def _parse_grade(raw: object, max_grade: Decimal) -> tuple[Decimal | None, str | None]:
    text = clean_text(raw)
    if not text:
        return None, "Grade is missing."
    if not _GRADE_PATTERN.fullmatch(text):
        return None, "Grade must be a number."
    try:
        number = Decimal(text)
    except InvalidOperation:
        return None, "Grade must be a number."
    if not number.is_finite():
        return None, "Grade must be a number."
    if number < 0:
        return None, "Grade cannot be negative."
    if number != number.quantize(TWO_PLACES):
        return None, "Grade can have at most 2 decimal places."
    number = number.quantize(TWO_PLACES)
    if number > max_grade:
        return None, f"Grade exceeds the maximum grade ({decimal_text(max_grade)})."
    return number, None


def _build_grade_rows(
    db: Session, activity: Activity, filename: str | None, data: bytes
) -> tuple[list[dict[str, object]], dict[str, int]]:
    raw_rows = _read_table(filename, data, _GRADE_COLUMNS, _GRADE_OPTIONAL_COLUMNS)

    students = {student.student_id: student for student in db.scalars(select(Student)).all()}
    subject_level = db.scalar(select(Subject.level).where(Subject.id == activity.subject_id))
    retakers = set(
        db.scalars(
            select(SubjectRetaker.student_id).where(
                SubjectRetaker.subject_id == activity.subject_id
            )
        )
    )
    existing = {
        grade.student_id: grade.grade
        for grade in db.scalars(
            select(Grade).where(Grade.activity_id == activity.id)
        ).all()
    }

    first_seen: dict[str, int] = {}
    rows: list[dict[str, object]] = []
    counts = {"add": 0, "update": 0, "invalid": 0}
    max_grade = Decimal(str(activity.max_grade)).quantize(TWO_PLACES)

    for raw in raw_rows:
        row_number = int(raw["row_number"])
        raw_id = str(raw["student_id"])
        uploaded_name = normalize_full_name(str(raw.get("full_name", "")))
        raw_grade = str(raw["grade"])
        row: dict[str, object] = {
            "row_number": row_number,
            "student_id": raw_id,
            "full_name": uploaded_name,
            "grade": raw_grade,
            "existing_grade": None,
            "retaking_level": None,
            "add_student": None,
            "status": "invalid",
            "reason": None,
        }

        if not raw_id:
            row["reason"] = "Student ID is missing."
        elif raw_id in first_seen:
            if raw_id in students:
                row["full_name"] = students[raw_id].full_name
            row["reason"] = (
                f"Duplicate Student ID in this file (first appears on row {first_seen[raw_id]})."
            )
        else:
            first_seen[raw_id] = row_number
            try:
                student_id = validate_student_id(raw_id)
            except ValueError as exc:
                row["reason"] = str(exc)
            else:
                row["student_id"] = student_id
                if student_id not in students:
                    row["reason"] = "Student ID is not in the authorized students list."
                else:
                    student = students[student_id]
                    row["full_name"] = student.full_name
                    # Students without a level yet are accepted, and so are corrections to
                    # grades from before a student moved to another level.
                    outsider = student.level not in (None, subject_level)
                    if outsider and student.id in retakers:
                        row["retaking_level"] = student.level
                        outsider = False
                    if student_id in existing:
                        row["existing_grade"] = decimal_number(existing[student_id])
                    parsed, error = _parse_grade(raw_grade, max_grade)
                    if error is not None:
                        row["reason"] = error
                    elif outsider and student_id not in existing:
                        row["reason"] = f"This student is in Level {student.level}."
                        row["add_student"] = student.id
                    else:
                        assert parsed is not None
                        row["grade"] = decimal_text(parsed)
                        row["status"] = "update" if student_id in existing else "add"

        counts[str(row["status"])] += 1
        rows.append(row)

    summary = {"total": len(rows), **counts}
    return rows, summary


def preview_grades(
    db: Session, activity: Activity, filename: str | None, data: bytes
) -> dict[str, object]:
    rows, summary = _build_grade_rows(db, activity, filename, data)
    return {
        "activity_id": activity.id,
        "activity_name": activity.activity_name,
        "max_grade": decimal_number(activity.max_grade),
        "rows": rows,
        "summary": summary,
    }


def commit_grades(
    db: Session, activity: Activity, filename: str | None, data: bytes
) -> dict[str, object]:
    rows, summary = _build_grade_rows(db, activity, filename, data)
    max_grade = Decimal(str(activity.max_grade)).quantize(TWO_PLACES)

    existing = {
        grade.student_id: grade
        for grade in db.scalars(
            select(Grade).where(Grade.activity_id == activity.id)
        ).all()
    }
    now = datetime.now(timezone.utc)
    added = 0
    updated = 0

    for row in rows:
        if row["status"] not in ("add", "update"):
            continue
        grade_value, error = _parse_grade(str(row["grade"]), max_grade)
        if error is not None or grade_value is None:
            # Defensive: validation was already performed above.
            continue
        student_id = str(row["student_id"])
        current = existing.get(student_id)
        if current is None:
            grade = Grade(
                student_id=student_id,
                activity_id=activity.id,
                grade=grade_value,
                updated_at=now,
            )
            db.add(grade)
            existing[student_id] = grade
            added += 1
        else:
            current.grade = grade_value
            current.updated_at = now
            updated += 1

    db.commit()
    return {
        "activity_id": activity.id,
        "total": summary["total"],
        "added": added,
        "updated": updated,
        "skipped": summary["invalid"],
        "rows": rows,
    }
