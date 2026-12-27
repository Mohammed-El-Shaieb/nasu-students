from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Student, User
from app.services.registration_codes import MAX_FAILURES
from tests.conftest import new_client
from tests.utils import register_student

WRONG_CODE = "AAAA-AAAA-AAAA"


def add_student(admin, student_id="20250123", full_name="Mohamed Mostafa Ahmed"):
    response = admin.post(
        "/api/admin/students", json={"student_id": student_id, "full_name": full_name}
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_code(admin, student):
    response = admin.post(f"/api/admin/students/{student['id']}/registration-code")
    assert response.status_code == 200, response.text
    return response.json()["code"]


def update_student(student_id="20250123", **values):
    with SessionLocal() as db:
        student = db.scalar(select(Student).where(Student.student_id == student_id))
        for name, value in values.items():
            setattr(student, name, value)
        db.commit()


def account_count():
    with SessionLocal() as db:
        return db.scalar(select(func.count(User.id)).where(User.role == "student"))


def test_registration_without_a_valid_code_fails(admin):
    add_student(admin)
    body = {
        "student_id": "20250123",
        "password": "Password123",
        "confirm_password": "Password123",
    }

    missing = new_client().post("/api/auth/register", json=body)
    assert missing.status_code == 422
    assert missing.json()["detail"] == "Registration code is required."
    blank = new_client().post("/api/auth/register", json={**body, "registration_code": "  "})
    assert blank.status_code == 422

    # No code issued yet, then a wrong one: the answer matches that for an unknown Student ID.
    not_issued = register_student(new_client(), code=WRONG_CODE)
    create_code(admin, admin.get("/api/admin/students").json()[0])
    wrong = register_student(new_client(), code=WRONG_CODE)
    unknown = register_student(new_client(), "99999999", code=WRONG_CODE)
    assert not_issued.status_code == wrong.status_code == unknown.status_code == 403
    assert not_issued.json() == wrong.json() == unknown.json()
    assert "set-cookie" not in wrong.headers
    assert account_count() == 0


def test_registration_with_a_valid_code_works_once(admin):
    student = add_student(admin)
    code = create_code(admin, student)

    with SessionLocal() as db:
        stored = db.scalar(select(Student.registration_code_hash))
        assert len(stored) == 64
        assert code.replace("-", "") not in stored.upper()

    # Case, spaces, and dashes do not matter.
    client = new_client()
    response = register_student(client, code=f" {code.lower().replace('-', ' ')} ")
    assert response.status_code == 201, response.text
    assert client.get("/api/auth/me").json()["student_id"] == "20250123"

    with SessionLocal() as db:
        assert db.scalar(select(Student.registration_code_hash)) is None
    assert register_student(new_client(), code=code).status_code == 409
    assert admin.post(f"/api/admin/students/{student['id']}/registration-code").status_code == 409


def test_a_code_belongs_to_one_student(admin):
    code = create_code(admin, add_student(admin))
    create_code(admin, add_student(admin, "20250124", "Ahmed Ali"))
    assert register_student(new_client(), "20250124", code=code).status_code == 403
    assert account_count() == 0


def test_expired_and_replaced_codes_are_rejected(admin):
    student = add_student(admin)
    old = create_code(admin, student)
    current = create_code(admin, student)
    assert register_student(new_client(), code=old).status_code == 403

    update_student(registration_code_expires_at=datetime.now(timezone.utc) - timedelta(seconds=1))
    expired = register_student(new_client(), code=current)
    assert expired.status_code == 403
    assert "expired" in expired.json()["detail"]
    assert admin.get("/api/admin/students").json()[0]["registration_code_status"] == "expired"
    assert account_count() == 0


def test_wrong_codes_are_limited_even_in_parallel(admin):
    student = add_student(admin)
    code = create_code(admin, student)

    with ThreadPoolExecutor(5) as pool:
        statuses = list(
            pool.map(
                lambda _: register_student(new_client(), code=WRONG_CODE).status_code,
                range(MAX_FAILURES + 5),
            )
        )
    assert statuses.count(403) == MAX_FAILURES
    assert statuses.count(429) == 5

    # The right code is refused during the pause and works after it.
    paused = register_student(new_client(), code=code)
    assert paused.status_code == 429
    assert int(paused.headers["retry-after"]) > 0
    update_student(registration_code_retry_at=datetime.now(timezone.utc) - timedelta(seconds=1))
    assert register_student(new_client(), code=code).status_code == 201


def test_new_code_lifts_the_pause(admin):
    student = add_student(admin)
    create_code(admin, student)
    for _ in range(MAX_FAILURES):
        register_student(new_client(), code=WRONG_CODE)
    assert register_student(new_client(), code=WRONG_CODE).status_code == 429
    assert register_student(new_client(), code=create_code(admin, student)).status_code == 201


def test_class_codes_cover_unregistered_students(admin):
    first = add_student(admin)
    add_student(admin, "20250124", "Ahmed Ali")
    add_student(admin, "20250125", "Omar Mohamed")
    assert register_student(new_client(), "20250125").status_code == 201
    kept = create_code(admin, first)

    result = admin.post("/api/admin/students/registration-codes", json={}).json()
    assert [row["student_id"] for row in result["codes"]] == ["20250124"]
    assert result["skipped_active"] == 1
    assert {
        s["student_id"]: s["registration_code_status"]
        for s in admin.get("/api/admin/students").json()
    } == {"20250123": "active", "20250124": "active", "20250125": "none"}

    replaced = admin.post(
        "/api/admin/students/registration-codes", json={"replace_active": True}
    ).json()
    codes = {row["student_id"]: row["code"] for row in replaced["codes"]}
    assert set(codes) == {"20250123", "20250124"}
    assert register_student(new_client(), "20250123", code=kept).status_code == 403
    for student_id, code in codes.items():
        assert register_student(new_client(), student_id, code=code).status_code == 201


def test_only_admins_can_issue_codes(admin):
    student = add_student(admin)
    urls = [
        "/api/admin/students/registration-codes",
        f"/api/admin/students/{student['id']}/registration-code",
    ]
    signed_in = new_client()
    csrf = register_student(signed_in).json()["csrf_token"]
    signed_in.headers.update({"X-CSRF-Token": csrf})
    for url in urls:
        assert new_client().post(url, json={}).status_code == 401
        assert signed_in.post(url, json={}).status_code == 403
    admin.headers.pop("X-CSRF-Token")
    for url in urls:
        assert admin.post(url, json={}).status_code == 403


def test_existing_accounts_still_sign_in(admin):
    add_student(admin)
    assert register_student(new_client()).status_code == 201
    response = new_client().post(
        "/api/auth/student/login", json={"student_id": "20250123", "password": "Password123"}
    )
    assert response.status_code == 200
