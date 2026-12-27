from tests.conftest import ADMIN_PASSWORD, ADMIN_USERNAME, new_client
from tests.test_student_portal import add_student, register_student


def sign_in(identifier, password):
    return new_client().post(
        "/api/auth/login", json={"identifier": identifier, "password": password}
    )


def test_students_and_administrators_use_the_same_form(admin):
    add_student(admin, "20250123", "Mohamed")
    register_student(new_client(), "20250123", "Password123")

    student = sign_in(" 20250123 ", "Password123")
    assert student.status_code == 200 and student.json()["role"] == "student"
    administrator = sign_in(ADMIN_USERNAME.upper(), ADMIN_PASSWORD)
    assert administrator.status_code == 200 and administrator.json()["role"] == "admin"

    # Nothing in a failure tells an administrator's username from an unknown Student ID.
    failures = [sign_in(name, "wrong-pass") for name in ("20250123", ADMIN_USERNAME, "nobody")]
    assert {(r.status_code, r.text) for r in failures} == {
        (401, '{"detail":"Invalid Student ID or password."}')
    }
    assert sign_in("", "x").status_code == 422


def test_a_student_id_wins_over_the_same_administrator_username(admin):
    add_student(admin, ADMIN_USERNAME, "Mohamed")
    register_student(new_client(), ADMIN_USERNAME, "Password123")
    assert sign_in(ADMIN_USERNAME, "Password123").json()["role"] == "student"


def test_administrators_can_sign_in_while_student_sign_in_is_off(admin):
    settings = admin.get("/api/admin/settings").json()
    response = admin.put("/api/admin/settings", json={**settings, "student_login_enabled": False})
    assert response.status_code == 200, response.text
    assert sign_in(ADMIN_USERNAME, ADMIN_PASSWORD).status_code == 200
    failures = [sign_in(name, "wrong-pass") for name in (ADMIN_USERNAME, "nobody")]
    assert {(r.status_code, r.text) for r in failures} == {
        (403, '{"detail":"Student sign-in is currently disabled by the administrator."}')
    }


def test_password_guessing_is_limited(admin):
    client = new_client()
    codes = [
        client.post(
            "/api/auth/login", json={"identifier": ADMIN_USERNAME, "password": "wrong-pass"}
        ).status_code
        for _ in range(11)
    ]
    assert codes == [401] * 10 + [429]
