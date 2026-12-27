from alembic import command
from alembic.config import Config
from sqlalchemy import text

from app.database import engine
from tests.conftest import BACKEND_DIR, new_client
from tests.utils import make_xlsx, register_student, xlsx_file

IDS = ["2510210101", "2510210102", "2610210103"]


def add_student(admin, student_id, level=None):
    response = admin.post(
        "/api/admin/students",
        json={"student_id": student_id, "full_name": f"Student {student_id}", "level": level},
    )
    assert response.status_code == 201, response.text
    return response.json()


def add_subject(admin, name, level, activities=("Quiz 1",)):
    subject = admin.post(
        "/api/admin/subjects", json={"subject_name": name, "level": level}
    ).json()
    subject["activities"] = [
        admin.post(
            f"/api/admin/subjects/{subject['id']}/activities",
            json={"activity_name": activity, "max_grade": 10},
        ).json()["id"]
        for activity in activities
    ]
    return subject


def upload(admin, activity_id, rows, step="commit"):
    data = make_xlsx(["Student ID", "Grade"], rows)
    response = admin.post(
        f"/api/admin/activities/{activity_id}/grades/{step}", files=xlsx_file("g.xlsx", data)
    )
    assert response.status_code == 200, response.text
    return response.json()


def move(admin, students, level):
    response = admin.post(
        "/api/admin/students/move", json={"ids": [s["id"] for s in students], "level": level}
    )
    assert response.status_code == 200, response.text
    return response.json()["moved"]


def seen(client):
    return {
        subject["subject_name"]: (
            subject["level"],
            subject["current"],
            subject["retaking"],
            [activity["grade"] for activity in subject["activities"]],
        )
        for subject in client.get("/api/student/grades").json()
    }


def test_existing_students_and_subjects_start_in_level_2():
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    command.downgrade(config, "0003_registration_codes")
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO students (student_id, full_name) VALUES ('1', 'Has account'), "
                    "('2', 'Has none')"
                )
            )
            conn.execute(
                text(
                    "INSERT INTO users (student_id, password_hash, role) "
                    "VALUES ('1', 'x', 'student')"
                )
            )
            conn.execute(text("INSERT INTO subjects (subject_name) VALUES ('DBMS')"))
            conn.execute(
                text(
                    "INSERT INTO activities (subject_id, activity_name, max_grade) "
                    "SELECT id, 'Quiz', 10 FROM subjects"
                )
            )
            conn.execute(
                text(
                    "INSERT INTO grades (student_id, activity_id, grade) "
                    "SELECT '1', id, 7.5 FROM activities"
                )
            )
    finally:
        command.upgrade(config, "head")
    with engine.connect() as conn:
        assert conn.scalars(text("SELECT level FROM students")).all() == [2, 2]
        assert conn.scalars(text("SELECT level FROM subjects")).all() == [2]
        assert float(conn.scalar(text("SELECT grade FROM grades"))) == 7.5


def test_registration_checks_the_level_against_the_class_list(admin):
    add_student(admin, IDS[0], level=2)
    add_student(admin, IDS[1])

    wrong = register_student(new_client(), IDS[0], level=1)
    assert wrong.status_code == 409
    assert wrong.json()["field"] == "level"
    assert register_student(new_client(), IDS[0], level=5).status_code == 422

    right = register_student(new_client(), IDS[0], level=2)
    assert right.status_code == 201
    assert right.json()["level"] == 2

    # The class list has no level for this one, so the student's choice is kept.
    assert register_student(new_client(), IDS[1], level=3).status_code == 201
    levels = {s["student_id"]: s["level"] for s in admin.get("/api/admin/students").json()}
    assert levels == {IDS[0]: 2, IDS[1]: 3}


def test_registration_needs_a_level(admin):
    add_student(admin, IDS[0])
    response = new_client().post(
        "/api/auth/register",
        json={"student_id": IDS[0], "password": "Password123", "confirm_password": "Password123"},
    )
    assert response.status_code == 422
    assert response.json()["detail"] == "Level is required."


def test_students_see_their_level_and_keep_older_grades_after_moving(admin):
    student = add_student(admin, IDS[0], level=1)
    maths = add_subject(admin, "Maths", 1, ["Quiz 1", "Quiz 2"])
    add_subject(admin, "Physics", 1)
    add_subject(admin, "DBMS", 2)
    upload(admin, maths["activities"][0], [[IDS[0], 8]])

    client = new_client()
    register_student(client, IDS[0], level=1)
    assert seen(client) == {
        "Maths": (1, True, False, [8.0, None]),
        "Physics": (1, True, False, [None]),
    }
    dbms_id = admin.get("/api/admin/subjects").json()[2]["id"]
    assert client.get(f"/api/student/subjects/{dbms_id}").status_code == 404

    assert move(admin, [student], 2) == 1
    assert move(admin, [student], 2) == 0
    assert client.get("/api/auth/me").json()["level"] == 2
    # Only what the student has grades for is kept from the older level.
    assert seen(client) == {
        "Maths": (1, False, False, [8.0]),
        "DBMS": (2, True, False, [None]),
    }

    # The grade now belongs to someone who moved on.
    (quiz, _) = admin.get(f"/api/admin/subjects/{maths['id']}").json()["activities"]
    assert (quiz["grades_count"], quiz["past_grades_count"]) == (0, 1)


def test_retaking_a_subject_from_another_level(admin):
    first, second, outsider = (
        add_student(admin, IDS[0], level=1),
        add_student(admin, IDS[1], level=2),
        add_student(admin, IDS[2], level=3),
    )
    maths = add_subject(admin, "Maths", 1)
    (quiz,) = maths["activities"]
    rows = [[IDS[0], 5], [IDS[1], 6], [IDS[2], 7]]

    preview = upload(admin, quiz, rows, "preview")
    assert [row["status"] for row in preview["rows"]] == ["add", "invalid", "invalid"]
    assert preview["rows"][1]["reason"] == "This student is in Level 2."
    assert preview["rows"][1]["add_student"] == second["id"]

    url = f"/api/admin/subjects/{maths['id']}/retakers"
    for _ in range(2):  # adding twice is harmless
        assert admin.put(f"{url}/{second['id']}").status_code == 204
    assert admin.put(f"{url}/999999").status_code == 404
    detail = admin.get(f"/api/admin/subjects/{maths['id']}").json()
    assert (detail["students_count"], detail["retaker_ids"]) == (1, [second["id"]])

    result = upload(admin, quiz, rows)
    assert (result["added"], result["skipped"]) == (2, 1)
    assert result["rows"][1]["retaking_level"] == 2

    client = new_client()
    register_student(client, IDS[1], level=2)
    assert seen(client) == {"Maths": (1, True, True, [6.0])}

    # No longer retaking: the grade stays, under the older level.
    assert admin.delete(f"{url}/{second['id']}").status_code == 204
    assert seen(client) == {"Maths": (1, False, False, [6.0])}
    # An existing grade can still be corrected.
    assert upload(admin, quiz, [[IDS[1], 9]])["updated"] == 1

    assert client.put(f"{url}/{first['id']}").status_code == 403
    assert client.post(
        "/api/admin/students/move", json={"ids": [outsider["id"]], "level": 1}
    ).status_code == 403


def test_grades_are_accepted_for_students_without_a_level_yet(admin):
    add_student(admin, IDS[0])
    maths = add_subject(admin, "Maths", 1)
    assert upload(admin, maths["activities"][0], [[IDS[0], 5]])["added"] == 1


def test_import_takes_the_level_from_the_file_or_the_choice(admin):
    data = make_xlsx(
        ["Student ID", "Full Name", "Level"],
        [["1", "One", "Level 3"], ["2", "Two", ""], ["3", "Three", 7]],
    )
    preview = admin.post(
        "/api/admin/students/import/preview", files=xlsx_file("s.xlsx", data), data={"level": 1}
    ).json()
    assert [(row["status"], row["level"]) for row in preview["rows"]] == [
        ("new", 3),
        ("new", 1),
        ("invalid", None),
    ]
    assert preview["rows"][2]["reason"] == "Level must be 1, 2, 3 or 4."
    admin.post("/api/admin/students/import/commit", files=xlsx_file("s.xlsx", data))
    levels = {s["student_id"]: s["level"] for s in admin.get("/api/admin/students").json()}
    assert levels == {"1": 3, "2": None}


def test_editing_keeps_levels_that_are_not_sent(admin):
    student = add_student(admin, IDS[0], level=3)
    url = f"/api/admin/students/{student['id']}"
    body = {"student_id": IDS[0], "full_name": "New Name"}
    assert admin.put(url, json=body).json()["level"] == 3
    assert admin.put(url, json={**body, "level": 4}).json()["level"] == 4

    subject = add_subject(admin, "Maths", 1)
    url = f"/api/admin/subjects/{subject['id']}"
    assert admin.put(url, json={"subject_name": "Algebra"}).json()["level"] == 1
    assert admin.put(url, json={"subject_name": "Algebra", "level": 2}).json()["level"] == 2
    assert admin.post("/api/admin/subjects", json={"subject_name": "X"}).status_code == 422


def test_export_of_one_level(admin):
    second = add_student(admin, IDS[1], level=2)
    first = add_student(admin, IDS[0], level=1)
    maths = add_subject(admin, "Maths", 1)
    dbms = add_subject(admin, "DBMS", 2)
    upload(admin, maths["activities"][0], [[IDS[0], 5]])
    upload(admin, dbms["activities"][0], [[IDS[1], 6]])
    move(admin, [first], 2)

    def export():
        response = admin.get("/api/admin/export?format=json&level=2")
        assert "level-2" in response.headers["content-disposition"]
        return {
            s["student_id"]: ({g["subject"]: g["grade"] for g in s["grades"]}, s["total"])
            for s in response.json()
        }

    # A mark from an older level is left out of the totals.
    assert export() == {IDS[0]: ({"DBMS": None}, None), IDS[1]: ({"DBMS": 6.0}, 6.0)}

    # Someone else retaking the subject doesn't bring that old mark back.
    admin.put(f"/api/admin/subjects/{maths['id']}/retakers/{second['id']}")
    assert export()[IDS[0]] == ({"Maths": None, "DBMS": None}, None)
    admin.put(f"/api/admin/subjects/{maths['id']}/retakers/{first['id']}")
    assert export()[IDS[0]] == ({"Maths": 5.0, "DBMS": None}, 5.0)
    assert len(admin.get("/api/admin/export?format=json").json()) == 2
