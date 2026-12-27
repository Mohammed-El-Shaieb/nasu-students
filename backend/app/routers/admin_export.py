"""Download of every student with their grades."""

import csv
import json
from datetime import date
from enum import StrEnum
from io import StringIO

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import Activity, Grade, Student, Subject, User
from app.validators import decimal_number, decimal_text

router = APIRouter(prefix="/api/admin", tags=["admin-export"])


class ExportFormat(StrEnum):
    csv = "csv"
    json = "json"


def _safe_cell(value: str) -> str:
    """Keep a spreadsheet from running text that looks like a formula."""
    return f"'{value}" if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


@router.get("/export")
def export_grades(
    format: ExportFormat,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    students = db.scalars(select(Student).order_by(Student.student_id)).all()
    activities = db.execute(
        select(Activity, Subject.subject_name)
        .join(Subject, Subject.id == Activity.subject_id)
        .order_by(Subject.created_at, Subject.id, Activity.created_at, Activity.id)
    ).all()
    grades = {
        (grade.student_id, grade.activity_id): grade.grade for grade in db.scalars(select(Grade))
    }

    if format is ExportFormat.csv:
        buffer = StringIO()
        writer = csv.writer(buffer)
        writer.writerow(
            ["Student ID", "Full Name"]
            + [
                _safe_cell(
                    f"{subject} - {activity.activity_name} (out of {decimal_text(activity.max_grade)})"
                )
                for activity, subject in activities
            ]
        )
        for student in students:
            row = [_safe_cell(student.student_id), _safe_cell(student.full_name)]
            for activity, _name in activities:
                grade = grades.get((student.student_id, activity.id))
                row.append("" if grade is None else decimal_text(grade))
            writer.writerow(row)
        # The byte order mark makes Excel read Arabic names correctly.
        content = buffer.getvalue().encode("utf-8-sig")
        media_type = "text/csv; charset=utf-8"
    else:
        data = [
            {
                "student_id": student.student_id,
                "full_name": student.full_name,
                "grades": [
                    {
                        "subject": subject,
                        "activity": activity.activity_name,
                        "grade": None if grade is None else decimal_number(grade),
                        "max_grade": decimal_number(activity.max_grade),
                    }
                    for activity, subject in activities
                    for grade in [grades.get((student.student_id, activity.id))]
                ],
            }
            for student in students
        ]
        content = json.dumps(data, ensure_ascii=False, indent=2).encode()
        media_type = "application/json"

    filename = f"nasu-students-{date.today().isoformat()}.{format}"
    return Response(
        content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
