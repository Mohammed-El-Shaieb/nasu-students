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


def fill(admin):
    add_student(admin, "00125", "نور حسن")
    add_student(admin, "20250124", "=HYPERLINK(1)")
    add_student(admin, "20250125", "Sara")
    subject = make_subject(admin, "DBMS")
    lab = make_activity(admin, subject["id"], "Lab 1", 10)
    quiz = make_activity(admin, subject["id"], "Quiz 1", 15)
    upload_grades(admin, lab["id"], [["00125", "Nour", 8.5], ["20250125", "Sara", 9.25]])
    upload_grades(admin, quiz["id"], [["20250125", "Sara", 12]])
    register_student(new_client(), "00125")


def test_csv_export_has_everything_about_every_student(admin):
    fill(admin)
    response = admin.get("/api/admin/export", params={"format": "csv"})
    assert response.status_code == 200
    assert response.headers["content-disposition"].endswith('.csv"')
    assert response.content.startswith(b"\xef\xbb\xbf")
    header, *rows = csv.reader(StringIO(response.content.decode("utf-8-sig")))
    assert header == [
        "Student ID",
        "Full Name",
        "Level",
        "DBMS - Lab 1 (out of 10)",
        "DBMS - Quiz 1 (out of 15)",
        "Total",
        "Total out of",
        "Account",
        "Registered at (UTC)",
        "Added at (UTC)",
    ]
    assert [row[:8] for row in rows] == [
        ["00125", "نور حسن", "2", "8.5", "", "8.5", "10", "Registered"],
        ["20250124", "'=HYPERLINK(1)", "", "", "", "", "", "Not registered"],
        ["20250125", "Sara", "", "9.25", "12", "21.25", "25", "Not registered"],
    ]
    assert rows[0][8] and rows[0][9]
    assert rows[1][8] == "" and rows[1][9]


def test_json_export_can_be_ordered_by_marks(admin):
    fill(admin)
    response = admin.get("/api/admin/export", params={"format": "json", "order": "marks"})
    assert response.headers["content-disposition"].endswith('.json"')
    assert "password" not in response.text and "argon2" not in response.text
    students = response.json()
    assert [s["student_id"] for s in students] == ["20250125", "00125", "20250124"]
    nour = students[1]
    assert nour.pop("registered_at") and nour.pop("added_at")
    assert nour == {
        "student_id": "00125",
        "full_name": "نور حسن",
        "level": 2,
        "grades": [
            {"subject": "DBMS", "level": 2, "activity": "Lab 1", "grade": 8.5, "max_grade": 10.0},
            {"subject": "DBMS", "level": 2, "activity": "Quiz 1", "grade": None, "max_grade": 15.0},
        ],
        "total": 8.5,
        "total_out_of": 10.0,
        "is_registered": True,
    }
    assert students[2]["total"] is None and students[2]["registered_at"] is None


def test_export_can_be_limited_to_chosen_students(admin):
    fill(admin)
    ids = {s["student_id"]: s["id"] for s in admin.get("/api/admin/students").json()}
    params = {"format": "json", "order": "marks", "student": [ids["00125"], ids["20250125"]]}
    response = admin.get("/api/admin/export", params=params)
    assert "selected" in response.headers["content-disposition"]
    assert [s["student_id"] for s in response.json()] == ["20250125", "00125"]

    # A student who was deleted meanwhile is left out rather than failing the export.
    params["student"] = [ids["00125"], 999999]
    response = admin.get("/api/admin/export", params=params)
    assert [s["student_id"] for s in response.json()] == ["00125"]
    for bad in ("0", "abc", str(2**31)):
        assert admin.get(f"/api/admin/export?format=csv&student={bad}").status_code == 422


def test_export_rejects_unknown_choices(admin):
    assert admin.get("/api/admin/export?format=xml").status_code == 422
    assert admin.get("/api/admin/export?format=csv&order=name").status_code == 422


def test_export_is_for_administrators_only(admin):
    add_student(admin, "20250123", "Mohamed")
    student = new_client()
    assert register_student(student, "20250123").status_code == 201
    assert student.get("/api/admin/export?format=csv").status_code == 403
    assert new_client().get("/api/admin/export?format=json").status_code == 401
