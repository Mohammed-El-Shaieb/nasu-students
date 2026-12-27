import csv
from io import StringIO

from tests.conftest import new_client
from tests.test_student_portal import (
    add_student,
    make_activity,
    make_subject,
    register_student,
    upload_grades,
)


def test_export_lists_every_student_with_their_grades(admin):
    add_student(admin, "00125", "نور حسن")
    add_student(admin, "20250124", "=HYPERLINK(1)")
    subject = make_subject(admin, "DBMS")
    lab = make_activity(admin, subject["id"], "Lab 1", 10)
    make_activity(admin, subject["id"], "Quiz 1", 15)
    upload_grades(admin, lab["id"], [["00125", "Nour", 8.5]])

    response = admin.get("/api/admin/export", params={"format": "csv"})
    assert response.status_code == 200
    assert response.headers["content-disposition"].endswith('.csv"')
    assert response.content.startswith(b"\xef\xbb\xbf")
    assert list(csv.reader(StringIO(response.content.decode("utf-8-sig")))) == [
        ["Student ID", "Full Name", "DBMS - Lab 1 (out of 10)", "DBMS - Quiz 1 (out of 15)"],
        ["00125", "نور حسن", "8.5", ""],
        ["20250124", "'=HYPERLINK(1)", "", ""],
    ]

    response = admin.get("/api/admin/export", params={"format": "json"})
    assert response.headers["content-disposition"].endswith('.json"')
    first, second = response.json()
    assert first == {
        "student_id": "00125",
        "full_name": "نور حسن",
        "grades": [
            {"subject": "DBMS", "activity": "Lab 1", "grade": 8.5, "max_grade": 10.0},
            {"subject": "DBMS", "activity": "Quiz 1", "grade": None, "max_grade": 15.0},
        ],
    }
    assert second["full_name"] == "=HYPERLINK(1)"
    assert admin.get("/api/admin/export", params={"format": "xml"}).status_code == 422


def test_export_is_for_administrators_only(admin):
    add_student(admin, "20250123", "Mohamed")
    student = new_client()
    assert register_student(student, "20250123").status_code == 201
    assert student.get("/api/admin/export?format=csv").status_code == 403
    assert new_client().get("/api/admin/export?format=json").status_code == 401
