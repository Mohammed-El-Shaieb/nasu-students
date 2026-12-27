from decimal import Decimal

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Activity, Grade, Subject
from tests.utils import csv_file, make_csv, make_xlsx, xlsx_file


def add_student(admin, student_id, full_name):
    response = admin.post(
        "/api/admin/students", json={"student_id": student_id, "full_name": full_name}
    )
    assert response.status_code == 201, response.text
    return response.json()


def make_subject(admin, name):
    response = admin.post("/api/admin/subjects", json={"subject_name": name, "level": 2})
    assert response.status_code == 201, response.text
    return response.json()


def make_activity(admin, subject_id, name, max_grade):
    response = admin.post(
        f"/api/admin/subjects/{subject_id}/activities",
        json={"activity_name": name, "max_grade": max_grade},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_subject_and_activity_management(admin):
    dbms = make_subject(admin, "DBMS")
    oop = make_subject(admin, "OOP")
    assert admin.post("/api/admin/subjects", json={"subject_name": "dbms", "level": 2}).status_code == 409
    assert admin.post("/api/admin/subjects", json={"subject_name": "   ", "level": 2}).status_code == 422

    subjects = admin.get("/api/admin/subjects").json()
    assert [s["subject_name"] for s in subjects] == ["DBMS", "OOP"]
    assert all(s["activity_count"] == 0 for s in subjects)

    # Rename subject
    response = admin.put(
        f"/api/admin/subjects/{oop['id']}", json={"subject_name": "Object Oriented Programming"}
    )
    assert response.status_code == 200
    assert response.json()["subject_name"] == "Object Oriented Programming"
    # Renaming to an existing subject name (case-insensitive) is rejected
    assert (
        admin.put(f"/api/admin/subjects/{oop['id']}", json={"subject_name": "dbms"}).status_code
        == 409
    )
    assert admin.put("/api/admin/subjects/99999", json={"subject_name": "Nope"}).status_code == 404

    # Activities are independent per subject, even with the same name
    lab = make_activity(admin, dbms["id"], "Lab 1", 10)
    quiz = make_activity(admin, dbms["id"], "Quiz 1", 15)
    oop_lab = make_activity(admin, oop["id"], "Lab 1", 20)
    assert lab["max_grade"] == 10.0
    assert lab["grades_count"] == 0
    duplicate = admin.post(
        f"/api/admin/subjects/{dbms['id']}/activities",
        json={"activity_name": "lab 1", "max_grade": 5},
    )
    assert duplicate.status_code == 409

    # Maximum grade validation
    for bad_value in [0, -5, "abc", 1.234, None, ""]:
        response = admin.post(
            f"/api/admin/subjects/{dbms['id']}/activities",
            json={"activity_name": "Bad Activity", "max_grade": bad_value},
        )
        assert response.status_code == 422, (bad_value, response.text)

    assert (
        admin.post(
            "/api/admin/subjects/99999/activities",
            json={"activity_name": "Lab 1", "max_grade": 10},
        ).status_code
        == 404
    )

    detail = admin.get(f"/api/admin/subjects/{dbms['id']}").json()
    assert detail["subject_name"] == "DBMS"
    assert detail["activity_count"] == 2
    assert [a["activity_name"] for a in detail["activities"]] == ["Lab 1", "Quiz 1"]
    assert admin.get("/api/admin/subjects/99999").status_code == 404

    # Edit activity name and maximum grade
    response = admin.put(
        f"/api/admin/activities/{lab['id']}",
        json={"activity_name": "Lab One", "max_grade": 12.5},
    )
    assert response.status_code == 200
    assert response.json()["activity_name"] == "Lab One"
    assert response.json()["max_grade"] == 12.5
    assert (
        admin.put(
            f"/api/admin/activities/{lab['id']}",
            json={"activity_name": "quiz 1", "max_grade": 12.5},
        ).status_code
        == 409
    )
    assert (
        admin.put(
            f"/api/admin/activities/{lab['id']}", json={"activity_name": "Lab One", "max_grade": 0}
        ).status_code
        == 422
    )
    assert admin.put("/api/admin/activities/99999", json={"activity_name": "X"}).status_code == 404

    # Delete activity
    assert admin.delete(f"/api/admin/activities/{quiz['id']}").status_code == 204
    assert admin.delete(f"/api/admin/activities/{quiz['id']}").status_code == 404
    assert admin.get(f"/api/admin/subjects/{dbms['id']}").json()["activity_count"] == 1

    # Deleting a subject cascades to its activities and grades
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    upload = admin.post(
        f"/api/admin/activities/{oop_lab['id']}/grades/commit",
        files=xlsx_file(
            "lab.xlsx",
            make_xlsx(["Student ID", "Full Name", "Grade"], [["20250123", "Mohamed", 15]]),
        ),
    )
    assert upload.status_code == 200 and upload.json()["added"] == 1

    assert admin.delete(f"/api/admin/subjects/{oop['id']}").status_code == 204
    assert admin.delete(f"/api/admin/subjects/{oop['id']}").status_code == 404
    db = SessionLocal()
    try:
        assert db.get(Activity, oop_lab["id"]) is None
        assert db.scalar(select(func.count(Grade.id))) == 0
        assert db.get(Subject, oop["id"]) is None
    finally:
        db.close()


def test_grade_upload_preview_commit_update_and_no_duplicates(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    add_student(admin, "20250124", "Ahmed Ali")
    add_student(admin, "20250125", "Omar Mohamed")
    add_student(admin, "20250126", "Nour Hassan")
    add_student(admin, "20250127", "Negative Grade")
    add_student(admin, "00125", "Leading Zero")

    dbms = make_subject(admin, "DBMS")
    lab = make_activity(admin, dbms["id"], "Lab 1", 10)
    quiz = make_activity(admin, dbms["id"], "Quiz 1", 15)

    first_file = make_xlsx(
        ["Student ID", "Full Name", "Grade"],
        [
            ["20250123", "Mohamed", 8],
            ["20250124", "Ahmed", "9.5"],
            ["20250123", "Duplicate", 7],
            ["20250125", "Omar", 11],
            ["20259999", "Ghost", 5],
            ["20250126", "Nour", "abc"],
            ["20250127", "Negative", -1],
            ["00125", "Leading Zero", ""],
            ["", "No ID", 5],
        ],
    )
    files = xlsx_file("lab1.xlsx", first_file)

    preview = admin.post(f"/api/admin/activities/{lab['id']}/grades/preview", files=files)
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["summary"] == {"total": 9, "add": 2, "update": 0, "invalid": 7}
    rows = body["rows"]
    assert rows[0]["row_number"] == 2 and rows[0]["status"] == "add"
    assert rows[0]["full_name"] == "Mohamed Mostafa Ahmed"  # taken from the database
    assert rows[1]["grade"] == "9.5" and rows[1]["status"] == "add"
    assert rows[2]["status"] == "invalid" and "Duplicate Student ID" in rows[2]["reason"]
    assert rows[3]["status"] == "invalid" and "maximum grade (10)" in rows[3]["reason"]
    assert rows[4]["status"] == "invalid" and "not in the authorized" in rows[4]["reason"]
    assert rows[5]["status"] == "invalid" and "must be a number" in rows[5]["reason"]
    assert rows[6]["status"] == "invalid" and "cannot be negative" in rows[6]["reason"]
    assert rows[7]["status"] == "invalid" and "Grade is missing" in rows[7]["reason"]
    assert rows[8]["status"] == "invalid" and "Student ID is missing" in rows[8]["reason"]

    # Preview does not write anything
    db = SessionLocal()
    try:
        assert db.scalar(select(func.count(Grade.id))) == 0
    finally:
        db.close()

    commit = admin.post(f"/api/admin/activities/{lab['id']}/grades/commit", files=files)
    assert commit.status_code == 200, commit.text
    result = commit.json()
    assert result["added"] == 2 and result["updated"] == 0 and result["skipped"] == 7

    db = SessionLocal()
    try:
        grades = {
            (g.student_id, g.activity_id): g.grade for g in db.scalars(select(Grade)).all()
        }
        assert grades[("20250123", lab["id"])] == Decimal("8.00")
        assert grades[("20250124", lab["id"])] == Decimal("9.50")
        assert len(grades) == 2
    finally:
        db.close()

    # Second upload: one update, one add, one invalid; rows missing from the file are kept
    second_file = xlsx_file(
        "lab1-update.xlsx",
        make_xlsx(
            ["Student ID", "Full Name", "Grade"],
            [
                ["20250123", "Mohamed", 9],
                ["20250125", "Omar", 10],
                ["20250124", "Ahmed", 15],
            ],
        ),
    )
    preview = admin.post(
        f"/api/admin/activities/{lab['id']}/grades/preview", files=second_file
    )
    assert preview.status_code == 200
    body = preview.json()
    assert body["summary"] == {"total": 3, "add": 1, "update": 1, "invalid": 1}
    assert body["rows"][0]["status"] == "update"
    assert body["rows"][0]["existing_grade"] == 8.0
    assert body["rows"][0]["grade"] == "9"
    assert body["rows"][1]["status"] == "add"
    assert body["rows"][2]["status"] == "invalid"

    commit = admin.post(f"/api/admin/activities/{lab['id']}/grades/commit", files=second_file)
    assert commit.status_code == 200
    result = commit.json()
    assert result["added"] == 1 and result["updated"] == 1 and result["skipped"] == 1

    db = SessionLocal()
    try:
        grades = {
            g.student_id: g.grade
            for g in db.scalars(select(Grade).where(Grade.activity_id == lab["id"])).all()
        }
        assert grades == {
            "20250123": Decimal("9.00"),
            "20250124": Decimal("9.50"),  # untouched because missing from the new file
            "20250125": Decimal("10.00"),
        }
        assert db.scalar(
            select(func.count(Grade.id)).where(Grade.activity_id == lab["id"])
        ) == 3
    finally:
        db.close()

    # CSV upload updating an existing grade and adding a leading-zero ID
    csv_update = admin.post(
        f"/api/admin/activities/{lab['id']}/grades/commit",
        files=csv_file(
            "lab1.csv",
            make_csv("Student ID,Full Name,Grade\r\n20250124,Ahmed Ali,7.25\r\n"),
        ),
    )
    assert csv_update.status_code == 200
    assert csv_update.json()["added"] == 0 and csv_update.json()["updated"] == 1

    csv_zero = admin.post(
        f"/api/admin/activities/{lab['id']}/grades/commit",
        files=csv_file(
            "lab1-zero.csv",
            make_csv("Student ID,Full Name,Grade\r\n00125,Leading Zero,6\r\n"),
        ),
    )
    assert csv_zero.status_code == 200
    assert csv_zero.json()["added"] == 1 and csv_zero.json()["updated"] == 0

    db = SessionLocal()
    try:
        grades = {
            g.student_id: g.grade
            for g in db.scalars(select(Grade).where(Grade.activity_id == lab["id"])).all()
        }
        assert grades["20250124"] == Decimal("7.25")
        assert grades["00125"] == Decimal("6.00")
        assert len(grades) == 4
    finally:
        db.close()

    # A new activity (Quiz 1) starts empty and does not touch Lab 1
    quiz_file = xlsx_file(
        "quiz1.xlsx",
        make_xlsx(
            ["Student ID", "Full Name", "Grade"],
            [["20250123", "Mohamed", 12], ["20250124", "Ahmed", 13]],
        ),
    )
    quiz_commit = admin.post(
        f"/api/admin/activities/{quiz['id']}/grades/commit", files=quiz_file
    )
    assert quiz_commit.status_code == 200
    assert quiz_commit.json()["added"] == 2
    db = SessionLocal()
    try:
        assert db.scalar(
            select(func.count(Grade.id)).where(Grade.activity_id == lab["id"])
        ) == 4
        assert db.scalar(
            select(func.count(Grade.id)).where(Grade.activity_id == quiz["id"])
        ) == 2
        assert db.scalar(
            select(func.count(Grade.id)).where(
                Grade.activity_id == quiz["id"], Grade.student_id == "20250125"
            )
        ) == 0
    finally:
        db.close()

    # Maximum grade cannot drop below the highest uploaded grade
    response = admin.put(f"/api/admin/activities/{lab['id']}", json={"max_grade": 9.5})
    assert response.status_code == 409
    assert "highest grade already uploaded (10)" in response.json()["detail"]
    response = admin.put(f"/api/admin/activities/{lab['id']}", json={"max_grade": 10})
    assert response.status_code == 200
    response = admin.put(
        f"/api/admin/activities/{lab['id']}",
        json={"activity_name": "Lab 1 - Final", "max_grade": 20},
    )
    assert response.status_code == 200
    assert response.json()["activity_name"] == "Lab 1 - Final"
    assert response.json()["max_grade"] == 20.0
    response = admin.put(f"/api/admin/activities/{lab['id']}", json={"max_grade": 9.99})
    assert response.status_code == 409
    # Raising or keeping the max above the highest grade works
    assert admin.put(f"/api/admin/activities/{lab['id']}", json={"max_grade": 10}).status_code == 200


def test_grade_upload_validation_and_file_errors(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    add_student(admin, "20250124", "Ahmed Ali")
    add_student(admin, "20250125", "Omar Mohamed")
    dbms = make_subject(admin, "DBMS")
    lab = make_activity(admin, dbms["id"], "Lab 1", 10)

    # Unsupported extension
    response = admin.post(
        f"/api/admin/activities/{lab['id']}/grades/preview",
        files={"file": ("grades.txt", b"Student ID,Full Name,Grade\n20250123,X,5\n", "text/plain")},
    )
    assert response.status_code == 400
    assert "Unsupported file type" in response.json()["detail"]

    # Missing required column
    response = admin.post(
        f"/api/admin/activities/{lab['id']}/grades/preview",
        files=xlsx_file(
            "grades.xlsx", make_xlsx(["Student ID", "Full Name"], [["20250123", "Mohamed"]])
        ),
    )
    assert response.status_code == 400
    assert "Missing required column(s): Grade" in response.json()["detail"]

    # Corrupt file
    response = admin.post(
        f"/api/admin/activities/{lab['id']}/grades/preview",
        files=xlsx_file("grades.xlsx", b"not an xlsx"),
    )
    assert response.status_code == 400
    assert "Could not read" in response.json()["detail"]

    # Unknown activity
    response = admin.post(
        "/api/admin/activities/99999/grades/preview",
        files=xlsx_file(
            "grades.xlsx",
            make_xlsx(["Student ID", "Full Name", "Grade"], [["20250123", "Mohamed", 5]]),
        ),
    )
    assert response.status_code == 404

    # Mixed invalid rows; nothing is saved when every row is invalid
    files = csv_file(
        "grades.csv",
        make_csv(
            "Student ID,Full Name,Grade\n"
            "20250123,Mohamed,8.555\n"
            "20250123,Mohamed,8\n"
            "20250124,Ahmed,10.5\n"
            "20250125,Omar,not-a-number\n"
        ),
    )
    preview = admin.post(f"/api/admin/activities/{lab['id']}/grades/preview", files=files)
    assert preview.status_code == 200, preview.text
    rows = preview.json()["rows"]
    assert preview.json()["summary"] == {"total": 4, "add": 0, "update": 0, "invalid": 4}
    assert "at most 2 decimal places" in rows[0]["reason"]
    # Second valid-looking row is a duplicate of the ID on row 2
    assert "Duplicate Student ID" in rows[1]["reason"]
    assert "maximum grade (10)" in rows[2]["reason"]
    assert "must be a number" in rows[3]["reason"]

    commit = admin.post(f"/api/admin/activities/{lab['id']}/grades/commit", files=files)
    assert commit.status_code == 200
    assert commit.json()["added"] == 0
    assert commit.json()["updated"] == 0
    assert commit.json()["skipped"] == 4
    db = SessionLocal()
    try:
        assert db.scalar(select(func.count(Grade.id))) == 0
    finally:
        db.close()

    # Zero is a valid grade and decimal values up to the max are accepted
    ok = admin.post(
        f"/api/admin/activities/{lab['id']}/grades/commit",
        files=csv_file(
            "grades.csv",
            make_csv("Student ID,Full Name,Grade\n20250123,Mohamed,0\n20250124,Ahmed,10.00\n"),
        ),
    )
    assert ok.status_code == 200
    assert ok.json()["added"] == 2
    db = SessionLocal()
    try:
        grades = {g.student_id: g.grade for g in db.scalars(select(Grade)).all()}
        assert grades == {"20250123": Decimal("0.00"), "20250124": Decimal("10.00")}
    finally:
        db.close()


def test_grade_upload_accepts_files_without_full_name(admin):
    add_student(admin, "00125", "Leading Zero")
    add_student(admin, "20250124", "Ahmed Ali")
    dbms = make_subject(admin, "DBMS")
    lab = make_activity(admin, dbms["id"], "Lab 1", 10)
    url = f"/api/admin/activities/{lab['id']}/grades"

    xlsx = xlsx_file(
        "grades.xlsx",
        make_xlsx(["Student ID", "Grade"], [["00125", 8], ["20259999", 5], ["20250124", 11]]),
    )
    preview = admin.post(f"{url}/preview", files=xlsx)
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["summary"] == {"total": 3, "add": 1, "update": 0, "invalid": 2}
    assert body["rows"][0]["full_name"] == "Leading Zero"  # taken from the database
    assert body["rows"][1]["full_name"] == ""
    assert "not in the authorized" in body["rows"][1]["reason"]

    commit = admin.post(f"{url}/commit", files=xlsx)
    assert commit.status_code == 200, commit.text
    assert (commit.json()["added"], commit.json()["skipped"]) == (1, 2)

    commit = admin.post(
        f"{url}/commit",
        files=csv_file("grades.csv", make_csv("Student ID,Grade\r\n00125,9\r\n20250124,7.5\r\n")),
    )
    assert commit.status_code == 200, commit.text
    assert (commit.json()["added"], commit.json()["updated"]) == (1, 1)

    db = SessionLocal()
    try:
        grades = {g.student_id: g.grade for g in db.scalars(select(Grade)).all()}
        assert grades == {"00125": Decimal("9.00"), "20250124": Decimal("7.50")}
    finally:
        db.close()

    # Student ID and Grade are still required, and the message says the name is not.
    response = admin.post(
        f"{url}/preview",
        files=csv_file("grades.csv", make_csv("Full Name,Grade\nAhmed Ali,5\n")),
    )
    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Missing required column(s): Student ID. "
        "Expected columns: Student ID | Full Name (optional) | Grade."
    )


def test_student_import_still_requires_full_name(admin):
    response = admin.post(
        "/api/admin/students/import/preview",
        files=csv_file("students.csv", make_csv("Student ID\n20250123\n")),
    )
    assert response.status_code == 400
    assert "Missing required column(s): Full Name" in response.json()["detail"]
