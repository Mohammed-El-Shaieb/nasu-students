"""Download of everything held about every student, except passwords."""

import csv
import json
from datetime import date, datetime, timezone
from enum import StrEnum
from io import StringIO
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import Activity, Grade, Student, Subject, SubjectRetaker, User
from app.schemas import MAX_ID
from app.validators import decimal_number, decimal_text

router = APIRouter(prefix="/api/admin", tags=["admin-export"])


class ExportFormat(StrEnum):
    csv = "csv"
    json = "json"


class ExportOrder(StrEnum):
    id = "id"
    marks = "marks"


def _safe_cell(value: str) -> str:
    """Keep a spreadsheet from running text that looks like a formula."""
    return f"'{value}" if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


def _utc_text(value: datetime | None) -> str:
    return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M") if value else ""


@router.get("/export")
def export_grades(
    format: ExportFormat,
    order: ExportOrder = ExportOrder.id,
    only: Annotated[
        list[Annotated[int, Field(ge=1, le=MAX_ID)]] | None, Query(alias="student")
    ] = None,
    level: Annotated[int | None, Query(ge=1, le=4)] = None,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    """Export every student, or only those whose `id` is given in `student`.

    With `level`, export that level's students and only their marks in its subjects and in
    the ones they are retaking.
    """
    query = select(Student).order_by(Student.student_id)
    if only is not None:
        query = query.where(Student.id.in_(only))
    if level is not None:
        query = query.where(Student.level == level)
    students = db.scalars(query).all()
    activities = db.execute(
        select(Activity, Subject)
        .join(Subject, Subject.id == Activity.subject_id)
        .order_by(Subject.created_at, Subject.id, Activity.created_at, Activity.id)
    ).all()
    grades = {
        (grade.student_id, grade.activity_id): grade.grade for grade in db.scalars(select(Grade))
    }
    if level is not None:
        chosen = {student.id: student.student_id for student in students}
        retaking = {
            (chosen[row.student_id], row.subject_id)
            for row in db.scalars(select(SubjectRetaker))
            if row.student_id in chosen
        }
        retaken = {subject_id for _student_id, subject_id in retaking}
        activities = [
            (activity, subject)
            for activity, subject in activities
            if subject.level == level or subject.id in retaken
        ]
        subject_of = {activity.id: subject for activity, subject in activities}
        grades = {
            (student_id, activity_id): grade
            for (student_id, activity_id), grade in grades.items()
            if activity_id in subject_of
            and (
                subject_of[activity_id].level == level
                or (student_id, subject_of[activity_id].id) in retaking
            )
        }

    registered_at = dict(
        db.execute(select(User.student_id, User.created_at).where(User.role == "student")).all()
    )

    # Totals count only the activities the student has a mark for. No marks means no total.
    totals = {}
    for student in students:
        marked = [
            (grades[student.student_id, activity.id], activity.max_grade)
            for activity, _name in activities
            if (student.student_id, activity.id) in grades
        ]
        if marked:
            totals[student.student_id] = tuple(sum(column) for column in zip(*marked))
    if order is ExportOrder.marks:
        # Stable, so equal totals stay in Student ID order. Students without marks go last.
        students = sorted(
            students, key=lambda s: totals.get(s.student_id, (-1,))[0], reverse=True
        )

    if format is ExportFormat.csv:
        buffer = StringIO()
        writer = csv.writer(buffer)
        writer.writerow(
            ["Student ID", "Full Name", "Level"]
            + [
                _safe_cell(
                    f"{subject.subject_name} - {activity.activity_name} (out of {decimal_text(activity.max_grade)})"
                )
                for activity, subject in activities
            ]
            + ["Total", "Total out of", "Account", "Registered at (UTC)", "Added at (UTC)"]
        )
        for student in students:
            row = [_safe_cell(student.student_id), _safe_cell(student.full_name)]
            row.append("" if student.level is None else str(student.level))
            for activity, _name in activities:
                grade = grades.get((student.student_id, activity.id))
                row.append("" if grade is None else decimal_text(grade))
            row += [decimal_text(n) for n in totals.get(student.student_id, ())] or ["", ""]
            row += [
                "Registered" if student.student_id in registered_at else "Not registered",
                _utc_text(registered_at.get(student.student_id)),
                _utc_text(student.created_at),
            ]
            writer.writerow(row)
        # The byte order mark makes Excel read Arabic names correctly.
        content = buffer.getvalue().encode("utf-8-sig")
        media_type = "text/csv; charset=utf-8"
    else:
        data = [
            {
                "student_id": student.student_id,
                "full_name": student.full_name,
                "level": student.level,
                "grades": [
                    {
                        "subject": subject.subject_name,
                        "level": subject.level,
                        "activity": activity.activity_name,
                        "grade": None if grade is None else decimal_number(grade),
                        "max_grade": decimal_number(activity.max_grade),
                    }
                    for activity, subject in activities
                    for grade in [grades.get((student.student_id, activity.id))]
                ],
                "total": None if total is None else decimal_number(total),
                "total_out_of": None if out_of is None else decimal_number(out_of),
                "is_registered": student.student_id in registered_at,
                "registered_at": registered_at.get(student.student_id),
                "added_at": student.created_at,
            }
            for student in students
            for total, out_of in [totals.get(student.student_id, (None, None))]
        ]
        content = json.dumps(
            data, ensure_ascii=False, indent=2, default=datetime.isoformat
        ).encode()
        media_type = "application/json"

    name = "nasu-students" if level is None else f"nasu-students-level-{level}"
    if only is not None:
        name += "-selected"
    filename = f"{name}-{date.today().isoformat()}.{format}"
    return Response(
        content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
