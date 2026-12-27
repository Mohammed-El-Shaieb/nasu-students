import json

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Activity, Grade, Subject
from tests.conftest import new_client
from tests.utils import make_xlsx, register_student, xlsx_file


def add_student(admin, student_id, full_name):
    response = admin.post(
        "/api/admin/students", json={"student_id": student_id, "full_name": full_name}
    )
    assert response.status_code == 201, response.text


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


def upload_grades(admin, activity_id, rows):
    response = admin.post(
        f"/api/admin/activities/{activity_id}/grades/commit",
        files=xlsx_file(
            "grades.xlsx", make_xlsx(["Student ID", "Full Name", "Grade"], rows)
        ),
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_students_only_see_their_own_grades(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    add_student(admin, "20250124", "Ahmed Ali")

    dbms = make_subject(admin, "DBMS")
    oop = make_subject(admin, "OOP")
    lab1 = make_activity(admin, dbms["id"], "Lab 1", 10)
    quiz1 = make_activity(admin, dbms["id"], "Quiz 1", 15)
    lab2 = make_activity(admin, dbms["id"], "Lab 2", 20)
    practical = make_activity(admin, oop["id"], "Practical 1", 25)

    upload_grades(
        admin,
        lab1["id"],
        [["20250123", "Mohamed", 8], ["20250124", "Ahmed", 9]],
    )
    upload_grades(admin, quiz1["id"], [["20250124", "Ahmed", 14]])

    # ---- Student A ----
    student_a = new_client()
    response = register_student(student_a, "20250123")
    assert response.status_code == 201
    csrf_a = response.json()["csrf_token"]

    subjects = student_a.get("/api/student/subjects")
    assert subjects.status_code == 200
    subject_list = subjects.json()
    assert subject_list == [
        {"id": dbms["id"], "subject_name": "DBMS", "activity_count": 3},
        {"id": oop["id"], "subject_name": "OOP", "activity_count": 1},
    ]
    # Subject cards contain nothing beyond name and activity count
    for item in subject_list:
        assert set(item) == {"id", "subject_name", "activity_count"}

    detail = student_a.get(f"/api/student/subjects/{dbms['id']}")
    assert detail.status_code == 200
    data = detail.json()
    assert data == {
        "id": dbms["id"],
        "subject_name": "DBMS",
        "activities": [
            {"id": lab1["id"], "activity_name": "Lab 1", "max_grade": 10.0, "grade": 8.0},
            {"id": quiz1["id"], "activity_name": "Quiz 1", "max_grade": 15.0, "grade": None},
            {"id": lab2["id"], "activity_name": "Lab 2", "max_grade": 20.0, "grade": None},
        ],
    }
    raw = json.dumps(data)
    assert "Ahmed" not in raw and "20250124" not in raw
    assert "gpa" not in raw.lower() and "total" not in raw.lower() and "average" not in raw.lower()

    oop_detail = student_a.get(f"/api/student/subjects/{oop['id']}")
    assert oop_detail.status_code == 200
    assert oop_detail.json()["activities"] == [
        {"id": practical["id"], "activity_name": "Practical 1", "max_grade": 25.0, "grade": None}
    ]

    # Trying to override the student through query parameters or headers has no effect
    sneaky = student_a.get(
        f"/api/student/subjects/{dbms['id']}",
        params={"student_id": "20250124", "studentId": "20250124"},
        headers={"X-Student-ID": "20250124"},
    )
    assert sneaky.status_code == 200
    assert sneaky.json()["activities"][0]["grade"] == 8.0
    assert sneaky.json()["activities"][1]["grade"] is None

    # Students cannot modify anything
    assert student_a.get(f"/api/admin/subjects/{dbms['id']}").status_code == 403
    assert (
        student_a.put(
            f"/api/admin/activities/{lab1['id']}",
            json={"activity_name": "Hacked", "max_grade": 100},
            headers={"X-CSRF-Token": csrf_a},
        ).status_code
        == 403
    )
    assert (
        student_a.post(
            f"/api/admin/activities/{lab1['id']}/grades/commit",
            files=xlsx_file(
                "hack.xlsx",
                make_xlsx(["Student ID", "Full Name", "Grade"], [["20250123", "Mohamed", 10]]),
            ),
        ).status_code
        == 403
    )
    assert (
        student_a.put(
            f"/api/admin/students/1",
            json={"student_id": "20250123", "full_name": "Hacked"},
            headers={"X-CSRF-Token": csrf_a},
        ).status_code
        == 403
    )
    assert student_a.delete(f"/api/student/subjects/{dbms['id']}").status_code in (403, 405)

    # ---- Student B ----
    student_b = new_client()
    assert register_student(student_b, "20250124").status_code == 201
    detail_b = student_b.get(f"/api/student/subjects/{dbms['id']}").json()
    grades_b = {a["activity_name"]: a["grade"] for a in detail_b["activities"]}
    assert grades_b == {"Lab 1": 9.0, "Quiz 1": 14.0, "Lab 2": None}
    raw_b = json.dumps(detail_b)
    assert "Mohamed" not in raw_b and "20250123" not in raw_b

    # Missing subject -> 404
    assert student_a.get("/api/student/subjects/99999").status_code == 404

    # ---- Persistence: fresh client / fresh login still sees the same data ----
    returning = new_client()
    login = returning.post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "Password123"},
    )
    assert login.status_code == 200
    assert returning.get(f"/api/student/subjects/{dbms['id']}").json() == data


def test_student_loses_access_immediately_when_removed(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    subject = make_subject(admin, "DBMS")
    activity = make_activity(admin, subject["id"], "Lab 1", 10)
    upload_grades(admin, activity["id"], [["20250123", "Mohamed", 8]])

    student = new_client()
    assert register_student(student, "20250123").status_code == 201
    assert student.get("/api/student/subjects").status_code == 200

    row = admin.get("/api/admin/students").json()[0]
    assert admin.delete(f"/api/admin/students/{row['id']}").status_code == 204

    assert student.get("/api/student/subjects").status_code == 401
    assert student.get(f"/api/student/subjects/{subject['id']}").status_code == 401

    db = SessionLocal()
    try:
        assert db.scalar(select(func.count(Subject.id))) == 1
        assert db.scalar(select(func.count(Activity.id))) == 1
        assert db.scalar(select(func.count(Grade.id))) == 0
    finally:
        db.close()


def test_grades_page_lists_every_subject_with_only_own_grades(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    add_student(admin, "20250124", "Ahmed Ali")
    dbms = make_subject(admin, "DBMS")
    oop = make_subject(admin, "OOP")
    lab = make_activity(admin, dbms["id"], "Lab 1", 10)
    quiz = make_activity(admin, dbms["id"], "Quiz 1", 15)
    upload_grades(admin, lab["id"], [["20250123", "Mohamed", 8], ["20250124", "Ahmed", 9]])
    upload_grades(admin, quiz["id"], [["20250124", "Ahmed", 14]])

    student = new_client()
    assert register_student(student, "20250123").status_code == 201
    response = student.get("/api/student/grades", params={"student_id": "20250124"})
    assert response.status_code == 200
    assert response.json() == [
        {
            "id": dbms["id"],
            "subject_name": "DBMS",
            "level": 2,
            "current": True,
            "retaking": False,
            "activities": [
                {"id": lab["id"], "activity_name": "Lab 1", "max_grade": 10.0, "grade": 8.0},
                {"id": quiz["id"], "activity_name": "Quiz 1", "max_grade": 15.0, "grade": None},
            ],
        },
        {"id": oop["id"], "subject_name": "OOP", "level": 2, "current": True, "retaking": False, "activities": []},
    ]

    assert new_client().get("/api/student/grades").status_code == 401
    assert admin.get("/api/student/grades").status_code == 403


def test_admin_views_the_grades_of_one_student(admin):
    add_student(admin, "20250123", "Mohamed")
    add_student(admin, "20250124", "Ahmed")
    for student in admin.get("/api/admin/students").json():
        admin.post("/api/admin/students/move", json={"ids": [student["id"]], "level": 2})
    subject = make_subject(admin, "DBMS")
    lab = make_activity(admin, subject["id"], "Lab 1", 10)
    make_activity(admin, subject["id"], "Quiz 1", 15)
    upload_grades(admin, lab["id"], [["20250123", "Mohamed", 8], ["20250124", "Ahmed", 9]])
    ids = {s["student_id"]: s["id"] for s in admin.get("/api/admin/students").json()}
    url = f"/api/admin/students/{ids['20250124']}/grades"

    (dbms,) = admin.get(url).json()
    assert dbms["subject_name"] == "DBMS"
    assert [(a["activity_name"], a["grade"], a["max_grade"]) for a in dbms["activities"]] == [
        ("Lab 1", 9.0, 10.0),
        ("Quiz 1", None, 15.0),
    ]

    assert admin.get("/api/admin/students/999999/grades").status_code == 404
    student = new_client()
    assert register_student(student, "20250123").status_code == 201
    assert student.get(url).status_code == 403
    assert new_client().get(url).status_code == 401
