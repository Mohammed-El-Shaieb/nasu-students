from tests.conftest import ADMIN_PASSWORD, ADMIN_USERNAME, new_client
from tests.utils import register_student


def add_student(admin_client, student_id="20250123", full_name="Mohamed Mostafa Ahmed"):
    response = admin_client.post(
        "/api/admin/students", json={"student_id": student_id, "full_name": full_name}
    )
    assert response.status_code == 201, response.text
    return response.json()


def set_access(admin_client, *, login=True, registration=True):
    response = admin_client.put(
        "/api/admin/settings",
        json={"student_login_enabled": login, "student_registration_enabled": registration},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_portal_status_defaults_to_open(client):
    response = client.get("/api/auth/portal-status")
    assert response.status_code == 200
    assert response.json() == {
        "student_login_enabled": True,
        "student_registration_enabled": True,
    }


def test_settings_endpoints_require_admin_and_csrf(admin, client):
    # Anonymous
    anonymous = new_client()
    assert anonymous.get("/api/admin/settings").status_code == 401
    assert (
        anonymous.put(
            "/api/admin/settings",
            json={"student_login_enabled": False, "student_registration_enabled": False},
        ).status_code
        == 401
    )

    # Admin can read
    response = admin.get("/api/admin/settings")
    assert response.status_code == 200
    assert response.json()["student_login_enabled"] is True
    assert response.json()["student_registration_enabled"] is True

    # Admin write without CSRF is rejected
    csrf = admin.headers.pop("X-CSRF-Token")
    try:
        missing_csrf = admin.put(
            "/api/admin/settings",
            json={"student_login_enabled": False, "student_registration_enabled": False},
        )
        assert missing_csrf.status_code == 403
        assert "csrf" in missing_csrf.json()["detail"].lower()
    finally:
        admin.headers["X-CSRF-Token"] = csrf

    # Student is forbidden from reading or changing settings
    add_student(admin, "20250123")
    student = new_client()
    register = register_student(student, "20250123")
    assert register.status_code == 201
    student.headers.update({"X-CSRF-Token": register.json()["csrf_token"]})
    assert student.get("/api/admin/settings").status_code == 403
    assert (
        student.put(
            "/api/admin/settings",
            json={"student_login_enabled": False, "student_registration_enabled": False},
        ).status_code
        == 403
    )


def test_disabling_registration_blocks_new_signups_but_keeps_login(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    add_student(admin, "20250124", "Sara Ali Hassan")
    add_student(admin, "20250125", "Omar Khaled")

    # First student registers while open.
    first = register_student(new_client(), "20250123")
    assert first.status_code == 201

    # Close registration only.
    updated = set_access(admin, login=True, registration=False)
    assert updated["student_login_enabled"] is True
    assert updated["student_registration_enabled"] is False
    assert updated["revoked_sessions"] == 0

    assert new_client().get("/api/auth/portal-status").json() == {
        "student_login_enabled": True,
        "student_registration_enabled": False,
    }

    # New registration is refused, even for an authorized Student ID.
    refused = register_student(new_client(), "20250124")
    assert refused.status_code == 403
    assert refused.json()["detail"] == (
        "Student registration is currently closed by the administrator."
    )

    # An already registered student can still sign in.
    login = new_client().post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "Password123"},
    )
    assert login.status_code == 200

    # Re-opening registration allows the pending student to register.
    set_access(admin, login=True, registration=True)
    allowed = register_student(new_client(), "20250124")
    assert allowed.status_code == 201
    assert allowed.json()["full_name"] == "Sara Ali Hassan"


def test_disabling_login_blocks_signin_and_revokes_student_sessions(admin):
    add_student(admin, "20250123", "Mohamed Mostafa Ahmed")
    add_student(admin, "20250124", "Sara Ali Hassan")

    first = new_client()
    assert register_student(first, "20250123").status_code == 201
    second = new_client()
    assert register_student(second, "20250124").status_code == 201
    assert first.get("/api/student/subjects").status_code == 200
    assert second.get("/api/auth/me").status_code == 200

    # Close student sign-in.
    updated = set_access(admin, login=False, registration=True)
    assert updated["student_login_enabled"] is False
    assert updated["student_registration_enabled"] is True
    assert updated["revoked_sessions"] == 2

    # Every existing student session is gone.
    assert first.get("/api/auth/me").status_code == 401
    assert first.get("/api/student/subjects").status_code == 401
    assert second.get("/api/auth/me").status_code == 401

    # New student logins are refused with a clear message.
    response = new_client().post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "Password123"},
    )
    assert response.status_code == 403
    assert response.json()["detail"] == (
        "Student sign-in is currently disabled by the administrator."
    )

    # The admin session is unaffected.
    assert admin.get("/api/auth/me").status_code == 200
    assert admin.get("/api/admin/settings").json()["student_login_enabled"] is False
    assert new_client().get("/api/auth/portal-status").json() == {
        "student_login_enabled": False,
        "student_registration_enabled": True,
    }

    # Re-enabling lets students sign in again with their existing passwords.
    set_access(admin, login=True, registration=True)
    re_login = new_client().post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "Password123"},
    )
    assert re_login.status_code == 200
    assert re_login.json()["full_name"] == "Mohamed Mostafa Ahmed"


def test_existing_student_session_rejected_if_login_is_switched_off_in_db(admin):
    """Defense in depth: even if a student session was not swept, load_session refuses it."""
    from sqlalchemy import update

    from app.database import SessionLocal
    from app.models import PortalSetting

    add_student(admin, "20250123")
    student = new_client()
    assert register_student(student, "20250123").status_code == 201

    db = SessionLocal()
    try:
        db.execute(update(PortalSetting).where(PortalSetting.id == 1).values(student_login_enabled=False))
        db.commit()
    finally:
        db.close()

    response = student.get("/api/student/subjects")
    assert response.status_code == 401
    assert "disabled" in response.json()["detail"].lower()
    assert student.get("/api/auth/me").status_code == 401


def test_admin_login_not_affected_by_student_login_switch(admin):
    set_access(admin, login=False, registration=False)
    fresh = new_client()
    response = fresh.post(
        "/api/auth/admin/login",
        json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD},
    )
    assert response.status_code == 200
    assert response.json()["role"] == "admin"
    assert fresh.get("/api/admin/settings").json()["student_login_enabled"] is False
