from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Grade, Student, User
from tests.conftest import new_client
from tests.utils import csv_file, make_csv, make_xlsx, register_student, xlsx_file


def add_student(admin_client, student_id, full_name):
    return admin_client.post(
        "/api/admin/students", json={"student_id": student_id, "full_name": full_name}
    )


def test_manual_student_management_search_and_edit(admin):
    response = add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    assert response.status_code == 201
    student = response.json()
    assert student["student_id"] == "20250123"
    assert student["is_registered"] is False
    assert student["id"]

    # Duplicate and validation errors
    duplicate = add_student(admin, "20250123", "Someone Else")
    assert duplicate.status_code == 409
    assert "already exists" in duplicate.json()["detail"].lower()

    assert add_student(admin, "bad id!", "Bad ID").status_code == 422
    assert add_student(admin, "20250124", "   ").status_code == 422
    assert add_student(admin, "20250124", "Ahmed Ali").status_code == 201
    assert add_student(admin, "20250125", "Omar Mohamed").status_code == 201

    # Search by name or ID
    all_students = admin.get("/api/admin/students").json()
    assert len(all_students) == 3
    by_name = admin.get("/api/admin/students", params={"search": "mohamed"}).json()
    assert {s["student_id"] for s in by_name} == {"20250123", "20250125"}
    by_name = admin.get("/api/admin/students", params={"search": "Omar"}).json()
    assert [s["student_id"] for s in by_name] == ["20250125"]
    by_id = admin.get("/api/admin/students", params={"search": "20250123"}).json()
    assert [s["student_id"] for s in by_id] == ["20250123"]
    wildcard = admin.get("/api/admin/students", params={"search": "%"}).json()
    assert wildcard == []

    # Registration status
    student_client = new_client()
    assert register_student(student_client, "20250123").status_code == 201
    rows = {s["student_id"]: s for s in admin.get("/api/admin/students").json()}
    assert rows["20250123"]["is_registered"] is True
    assert rows["20250124"]["is_registered"] is False

    # Editing to an existing Student ID is rejected
    pk = rows["20250123"]["id"]
    response = admin.put(
        f"/api/admin/students/{pk}",
        json={"student_id": "20250124", "full_name": "Mohamed Mostafa Ahmed"},
    )
    assert response.status_code == 409

    # Editing name only
    response = admin.put(
        f"/api/admin/students/{pk}",
        json={"student_id": "20250123", "full_name": "Mohamed Mostafa Ahmed Ali"},
    )
    assert response.status_code == 200
    assert response.json()["full_name"] == "Mohamed Mostafa Ahmed Ali"
    assert response.json()["is_registered"] is True

    # Changing the Student ID cascades to the account and login credentials
    response = admin.put(
        f"/api/admin/students/{pk}",
        json={"student_id": "20250001", "full_name": "Mohamed Mostafa Ahmed Ali"},
    )
    assert response.status_code == 200
    assert response.json()["student_id"] == "20250001"
    assert admin.get("/api/admin/students", params={"search": "20250001"}).json()[0]["is_registered"] is True

    # Existing session now reports the new Student ID
    me = student_client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["student_id"] == "20250001"
    assert me.json()["full_name"] == "Mohamed Mostafa Ahmed Ali"

    # Old ID no longer works for login; new ID does
    other = new_client()
    old_login = other.post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "Password123"},
    )
    assert old_login.status_code == 401
    new_login = other.post(
        "/api/auth/student/login",
        json={"student_id": "20250001", "password": "Password123"},
    )
    assert new_login.status_code == 200
    assert other.get("/api/auth/me").json()["student_id"] == "20250001"

    # Missing student returns 404
    assert (
        admin.put(
            "/api/admin/students/99999",
            json={"student_id": "99999999", "full_name": "Nobody Here"},
        ).status_code
        == 404
    )


def test_edit_student_id_keeps_grades_and_session(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    subject = admin.post("/api/admin/subjects", json={"subject_name": "DBMS", "level": 2}).json()
    activity = admin.post(
        f"/api/admin/subjects/{subject['id']}/activities",
        json={"activity_name": "Lab 1", "max_grade": 10},
    ).json()
    upload = admin.post(
        f"/api/admin/activities/{activity['id']}/grades/commit",
        files=xlsx_file(
            "lab1.xlsx", make_xlsx(["Student ID", "Full Name", "Grade"], [["20250123", "Mohamed", 8]])
        ),
    )
    assert upload.status_code == 200, upload.text
    assert upload.json()["added"] == 1

    student = new_client()
    assert register_student(student, "20250123").status_code == 201
    student_pk = admin.get("/api/admin/students").json()[0]["id"]

    response = admin.put(
        f"/api/admin/students/{student_pk}",
        json={"student_id": "000123", "full_name": "Mohamed Mostafa Ahmed"},
    )
    assert response.status_code == 200

    detail = student.get(f"/api/student/subjects/{subject['id']}")
    assert detail.status_code == 200
    assert detail.json()["activities"][0]["grade"] == 8.0

    db = SessionLocal()
    try:
        assert db.scalar(select(Grade.student_id)) == "000123"
        assert db.scalar(select(User.student_id).where(User.role == "student")) == "000123"
    finally:
        db.close()


def test_delete_student_revokes_authorization_account_access_and_grades(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    add_student(admin, "20250124", "Ahmed Ali")
    subject = admin.post("/api/admin/subjects", json={"subject_name": "DBMS", "level": 2}).json()
    activity = admin.post(
        f"/api/admin/subjects/{subject['id']}/activities",
        json={"activity_name": "Lab 1", "max_grade": 10},
    ).json()
    admin.post(
        f"/api/admin/activities/{activity['id']}/grades/commit",
        files=xlsx_file(
            "lab1.xlsx",
            make_xlsx(
                ["Student ID", "Full Name", "Grade"],
                [["20250123", "Mohamed", 8], ["20250124", "Ahmed", 9]],
            ),
        ),
    )

    student = new_client()
    assert register_student(student, "20250123").status_code == 201
    assert student.get("/api/student/subjects").status_code == 200
    target = next(
        s
        for s in admin.get("/api/admin/students").json()
        if s["student_id"] == "20250123"
    )

    response = admin.delete(f"/api/admin/students/{target['id']}")
    assert response.status_code == 204

    remaining = admin.get("/api/admin/students").json()
    assert [s["student_id"] for s in remaining] == ["20250124"]

    # Account session and access are gone
    assert student.get("/api/auth/me").status_code == 401
    assert student.get("/api/student/subjects").status_code == 401
    fresh = new_client()
    login = fresh.post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "Password123"},
    )
    assert login.status_code == 401

    # Authorization is revoked: cannot simply re-register
    assert register_student(new_client(), "20250123").status_code == 403

    db = SessionLocal()
    try:
        assert db.scalar(select(func.count(Grade.id)).where(Grade.student_id == "20250123")) == 0
        assert db.scalar(select(func.count(Grade.id)).where(Grade.student_id == "20250124")) == 1
        assert db.scalar(select(func.count(User.id)).where(User.student_id == "20250123")) == 0
        assert db.scalar(select(User.id).where(User.student_id == "20250123")) is None
    finally:
        db.close()

    # Admin can explicitly re-authorize the ID later
    assert add_student(admin, "20250123", "Mohamed Mostafa Ahmed").status_code == 201
    assert register_student(new_client(), "20250123").status_code == 201

    # Deleting a missing student returns 404
    assert admin.delete("/api/admin/students/99999").status_code == 404


def test_student_excel_import_preview_and_commit(admin):
    add_student(admin, "20250124", "Existing Name")

    workbook = make_xlsx(
        ["Student ID", "Full Name"],
        [
            ["20250123", "Mohamed Mostafa Ahmed"],
            ["00125", "Leading Zero Student"],
            ["20250124", "Different Name"],
            ["20250123", "Duplicate Row"],
            ["", "No ID"],
            ["bad id!", "Bad ID"],
            ["20250126", ""],
            [20250127, "Numeric ID Student"],
            ["20250128", "   "],
        ],
    )
    files = xlsx_file("students.xlsx", workbook)

    preview = admin.post("/api/admin/students/import/preview", files=files)
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["summary"] == {"total": 9, "new": 3, "existing": 1, "invalid": 5}

    rows = body["rows"]
    # Row numbers include the header row
    assert rows[0]["row_number"] == 2
    assert rows[0]["status"] == "new"
    assert rows[1]["student_id"] == "00125"
    assert rows[1]["status"] == "new"
    assert rows[2]["status"] == "existing"
    assert "skipped" in rows[2]["reason"].lower()
    assert rows[3]["status"] == "invalid"
    assert "Duplicate" in rows[3]["reason"]
    assert rows[4]["status"] == "invalid"
    assert rows[5]["status"] == "invalid"
    assert rows[6]["status"] == "invalid" and "Full name" in rows[6]["reason"]
    assert rows[7]["student_id"] == "20250127" and rows[7]["status"] == "new"
    assert rows[8]["status"] == "invalid"

    # Preview must not modify the database
    db = SessionLocal()
    try:
        assert db.scalar(select(func.count(Student.id))) == 1
    finally:
        db.close()

    commit = admin.post("/api/admin/students/import/commit", files=files)
    assert commit.status_code == 200, commit.text
    result = commit.json()
    assert result["imported"] == 3
    assert result["skipped_existing"] == 1
    assert result["invalid"] == 5
    assert result["total"] == 9

    db = SessionLocal()
    try:
        stored = {s.student_id: s for s in db.scalars(select(Student)).all()}
        assert set(stored) == {"20250123", "00125", "20250124", "20250127"}
        # Existing student was not overwritten
        assert stored["20250124"].full_name == "Existing Name"
        assert stored["00125"].full_name == "Leading Zero Student"
        assert stored["20250127"].full_name == "Numeric ID Student"
        assert all(s.is_authorized for s in stored.values())
        # No accounts/passwords are created automatically by the import
        assert db.scalar(select(func.count(User.id)).where(User.role == "student")) == 0
    finally:
        db.close()

    # Imported students can now register
    student = new_client()
    assert register_student(student, "00125", "Password123").status_code == 201

    # Re-importing the same file changes nothing and reports existing rows as skipped
    again = admin.post("/api/admin/students/import/commit", files=files)
    assert again.status_code == 200
    assert again.json()["imported"] == 0
    assert again.json()["skipped_existing"] == 4
    assert again.json()["invalid"] == 5
    db = SessionLocal()
    try:
        assert db.scalar(select(func.count(Student.id))) == 4
    finally:
        db.close()


def test_csv_student_import_preserves_leading_zeros(admin):
    csv_data = make_csv("Student ID,Full Name\r\n00042,Zero Padded Student\r\n20250129,CSV Student\r\n")
    files = csv_file("students.csv", csv_data)
    preview = admin.post("/api/admin/students/import/preview", files=files)
    assert preview.status_code == 200, preview.text
    assert [r["student_id"] for r in preview.json()["rows"]] == ["00042", "20250129"]
    assert preview.json()["summary"]["new"] == 2

    commit = admin.post("/api/admin/students/import/commit", files=files)
    assert commit.status_code == 200
    assert commit.json()["imported"] == 2
    db = SessionLocal()
    try:
        assert set(db.scalars(select(Student.student_id)).all()) == {"00042", "20250129"}
    finally:
        db.close()


def test_student_import_file_errors(admin):
    # Unsupported extension
    response = admin.post(
        "/api/admin/students/import/preview",
        files={"file": ("students.txt", b"Student ID,Full Name\n1,Test\n", "text/plain")},
    )
    assert response.status_code == 400
    assert "Unsupported file type" in response.json()["detail"]

    # Missing column
    response = admin.post(
        "/api/admin/students/import/preview",
        files=xlsx_file("students.xlsx", make_xlsx(["Student ID"], [["20250123"]])),
    )
    assert response.status_code == 400
    assert "Missing required column" in response.json()["detail"]
    assert "Full Name" in response.json()["detail"]

    # Header only (no data rows)
    response = admin.post(
        "/api/admin/students/import/preview",
        files=xlsx_file("students.xlsx", make_xlsx(["Student ID", "Full Name"], [])),
    )
    assert response.status_code == 400
    assert "does not contain any data rows" in response.json()["detail"]

    # Corrupt file
    response = admin.post(
        "/api/admin/students/import/preview",
        files=xlsx_file("students.xlsx", b"this is not an excel workbook"),
    )
    assert response.status_code == 400
    assert "Could not read" in response.json()["detail"]

    # Empty file
    response = admin.post(
        "/api/admin/students/import/preview",
        files=csv_file("students.csv", b""),
    )
    assert response.status_code == 400

    # Excel header aliases and extra columns are tolerated
    response = admin.post(
        "/api/admin/students/import/preview",
        files=xlsx_file(
            "students.xlsx",
            make_xlsx(["student_id", "NAME", "Notes"], [["20250130", "Ali", "ignored"]]),
        ),
    )
    assert response.status_code == 200
    assert response.json()["summary"]["new"] == 1
