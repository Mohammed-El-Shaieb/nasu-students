from io import BytesIO

from openpyxl import Workbook
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Student
from app.services.registration_codes import issue_code


def make_xlsx(headers: list[str], rows: list[list[object]]) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Sheet1"
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def make_csv(text: str) -> bytes:
    return text.encode("utf-8-sig")


def xlsx_file(filename: str, data: bytes):
    return {
        "file": (
            filename,
            data,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }


def csv_file(filename: str, data: bytes):
    return {"file": (filename, data, "text/csv")}


def issue_registration_code(student_id: str) -> str | None:
    """Give a listed student a code directly in the database (None if not on the list)."""
    with SessionLocal() as db:
        student = db.scalar(select(Student).where(Student.student_id == student_id))
        if student is None:
            return None
        code = issue_code(student)
        db.commit()
        return code


def register_student(
    client,
    student_id: str = "20250123",
    password: str = "Password123",
    code: str | None = None,
):
    """Register with the given code, or with a freshly issued valid one."""
    if code is None:
        code = issue_registration_code(student_id) or "AAAA-AAAA-AAAA"
    return client.post(
        "/api/auth/register",
        json={
            "student_id": student_id,
            "registration_code": code,
            "password": password,
            "confirm_password": password,
        },
    )
