from datetime import datetime, timedelta, timezone

from sqlalchemy import select, text

from app.database import SessionLocal, engine
from app.models import User, UserSession, Student
from tests.conftest import ADMIN_PASSWORD, ADMIN_USERNAME, new_client
from tests.utils import register_student


def add_student(admin_client, student_id="20250123", full_name="Mohamed Mostafa Ahmed"):
    response = admin_client.post(
        "/api/admin/students", json={"student_id": student_id, "full_name": full_name}
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_unauthorized_student_cannot_register(client):
    response = register_student(client, "99999999")
    assert response.status_code == 403
    assert "not authorized" in response.json()["detail"].lower()

    db = SessionLocal()
    try:
        assert db.scalar(select(User).where(User.role == "student")) is None
    finally:
        db.close()


def test_registration_validation_and_single_registration(admin, client):
    add_student(admin)

    # Password confirmation mismatch
    response = client.post(
        "/api/auth/register",
        json={
            "student_id": "20250123",
            "registration_code": "AAAA-AAAA-AAAA",
            "password": "Password123",
            "confirm_password": "Password124",
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"] == "Passwords do not match."

    # Too short
    response = register_student(client, "20250123", "short")
    assert response.status_code == 422
    assert "at least 8" in response.json()["detail"]

    # Successful registration auto-creates a session
    response = register_student(client, "20250123")
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["role"] == "student"
    assert body["student_id"] == "20250123"
    assert body["full_name"] == "Mohamed Mostafa Ahmed"
    assert body["csrf_token"]
    set_cookie = response.headers["set-cookie"]
    assert "HttpOnly" in set_cookie
    assert "SameSite=lax" in set_cookie.lower() or "samesite=lax" in set_cookie.lower()
    assert "classgrades_session=" in set_cookie

    # Password stored as Argon2id hash, never plaintext
    db = SessionLocal()
    try:
        user = db.scalar(select(User).where(User.student_id == "20250123"))
        assert user is not None
        assert user.password_hash.startswith("$argon2id$")
        assert "Password123" not in user.password_hash
    finally:
        db.close()

    # Second registration for the same ID is rejected
    other = new_client()
    response = register_student(other, "20250123")
    assert response.status_code == 409
    assert "already registered" in response.json()["detail"].lower()

    # Existing session can call /me
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["student_id"] == "20250123"


def test_student_login_logout_and_invalid_credentials(admin, client, ):
    add_student(admin)
    assert register_student(new_client(), "20250123").status_code == 201

    student = new_client()
    # Wrong password
    response = student.post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "WrongPassword1"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid Student ID or password."

    # Non-existent ID gets the same generic error
    response = student.post(
        "/api/auth/student/login",
        json={"student_id": "nobody", "password": "WrongPassword1"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid Student ID or password."

    # Valid login
    response = student.post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "Password123"},
    )
    assert response.status_code == 200
    csrf = response.json()["csrf_token"]
    assert student.get("/api/student/subjects").status_code == 200

    # Logout requires the CSRF token and invalidates the server-side session
    assert student.post("/api/auth/logout").status_code == 403
    response = student.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})
    assert response.status_code == 204
    assert student.get("/api/student/subjects").status_code == 401
    assert student.get("/api/auth/me").status_code == 401

    # Login page still works with the student ID (account persists)
    response = student.post(
        "/api/auth/student/login",
        json={"student_id": "20250123", "password": "Password123"},
    )
    assert response.status_code == 200


def test_protected_routes_and_role_isolation(admin, client):
    # Unauthenticated requests are rejected
    anon = new_client()
    assert anon.get("/api/student/subjects").status_code == 401
    assert anon.get("/api/admin/students").status_code == 401
    assert anon.get("/api/auth/me").status_code == 401

    # Student cannot access admin routes
    add_student(admin)
    student = new_client()
    response = register_student(student, "20250123")
    csrf = response.json()["csrf_token"]
    student.headers.update({"X-CSRF-Token": csrf})

    assert student.get("/api/admin/students").status_code == 403
    assert student.get("/api/admin/subjects").status_code == 403
    assert (
        student.post(
            "/api/admin/students",
            json={"student_id": "20250124", "full_name": "Someone Else"},
        ).status_code
        == 403
    )
    assert (
        student.post("/api/admin/subjects", json={"subject_name": "Hacked"}).status_code
        == 403
    )
    assert student.get("/api/admin/students").json()["detail"] == "Administrator access required."

    # Admin cannot use student-only routes
    admin.headers.pop("X-CSRF-Token", None)  # GET works without CSRF header
    assert admin.get("/api/student/subjects").status_code == 403
    assert admin.get("/api/auth/me").json()["role"] == "admin"


def test_admin_authentication_and_csrf(client):
    # Wrong credentials
    assert (
        client.post(
            "/api/auth/admin/login", json={"username": "admin", "password": "nope-nope"}
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/admin/login", json={"username": "ghost", "password": ADMIN_PASSWORD}
        ).status_code
        == 401
    )

    # Public admin registration does not exist
    assert (
        client.post(
            "/api/auth/register",
            json={"username": "evil", "password": "Password123", "confirm_password": "Password123"},
        ).status_code
        == 422
    )

    # Valid admin login
    response = client.post(
        "/api/auth/admin/login", json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["role"] == "admin"
    assert "csrf_token" in body
    assert client.get("/api/auth/me").json()["username"] == ADMIN_USERNAME
    assert client.get("/api/admin/students").status_code == 200

    # State-changing admin calls require CSRF
    response = client.post(
        "/api/admin/subjects", json={"subject_name": "Without CSRF"}
    )
    assert response.status_code == 403
    assert "CSRF" in response.json()["detail"]

    client.headers.update({"X-CSRF-Token": body["csrf_token"]})
    assert client.post("/api/admin/subjects", json={"subject_name": "With CSRF"}).status_code == 201

    # Admin logout
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/admin/students").status_code == 401


def test_sessions_expire_after_30_minutes_of_inactivity(admin, client):
    add_student(admin)
    student = new_client()
    assert register_student(student, "20250123").status_code == 201
    assert student.get("/api/student/subjects").status_code == 200

    db = SessionLocal()
    try:
        session = db.scalar(
            select(UserSession)
            .join(User, User.id == UserSession.user_id)
            .where(User.role == "student")
        )
        assert session is not None
        session.last_seen_at = datetime.now(timezone.utc) - timedelta(minutes=31)
        db.commit()
        session_id = session.id
    finally:
        db.close()

    response = student.get("/api/student/subjects")
    assert response.status_code == 401
    assert "expired" in response.json()["detail"].lower()

    # Expired session was deleted server-side
    db = SessionLocal()
    try:
        assert db.get(UserSession, session_id) is None
    finally:
        db.close()


def test_auth_check_reports_an_expired_session(admin, client):
    """The sign-in pages rely on this wording to explain why the user was signed out."""
    db = SessionLocal()
    try:
        session = db.scalar(select(UserSession))
        session.last_seen_at = datetime.now(timezone.utc) - timedelta(minutes=31)
        db.commit()
    finally:
        db.close()

    response = client.get("/api/auth/me")
    assert response.status_code == 401
    assert response.json()["detail"] == "Your session has expired. Please sign in again."

    # A visitor without a session is simply signed out, not expired.
    response = new_client().get("/api/auth/me")
    assert response.status_code == 401
    assert "expired" not in response.json()["detail"].lower()


def test_raw_session_tokens_are_not_stored_in_database(admin, client):
    add_student(admin)
    student = new_client()
    response = register_student(student, "20250123")
    assert response.status_code == 201
    raw_cookie = student.cookies.get("classgrades_session")
    assert raw_cookie
    db = SessionLocal()
    try:
        session = db.scalar(
            select(UserSession)
            .join(User, User.id == UserSession.user_id)
            .where(User.role == "student")
        )
        assert session is not None
        assert session.token_hash != raw_cookie
        assert len(session.token_hash) == 64
    finally:
        db.close()
