from io import BytesIO

from openpyxl import Workbook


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


def register_student(
    client,
    student_id: str = "20250123",
    password: str = "Password123",
    level: int = 2,
):
    return client.post(
        "/api/auth/register",
        json={
            "student_id": student_id,
            "level": level,
            "password": password,
            "confirm_password": password,
        },
    )
