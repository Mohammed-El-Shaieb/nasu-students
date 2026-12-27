"""Admin-set passwords, sign-in throttling, and hostile-input handling."""

import pytest

from app import cli
from app.config import Settings, settings
from app.services.login_throttle import MAX_ATTEMPTS
from tests.conftest import ADMIN_PASSWORD, ADMIN_USERNAME, new_client
from tests.utils import register_student


def add_student(admin, student_id="20250123"):
    response = admin.post(
        "/api/admin/students", json={"student_id": student_id, "full_name": "Test Student"}
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def login(student_id, password):
    return new_client().post(
        "/api/auth/student/login", json={"student_id": student_id, "password": password}
    )


def test_admin_replaces_password_and_revokes_sessions(admin):
    pk = add_student(admin)
    student = new_client()
    assert register_student(student, password="OldPassword1").status_code == 201
    assert student.get("/api/auth/me").status_code == 200

    response = admin.put(f"/api/admin/students/{pk}/password", json={"password": "NewPassword1"})
    assert response.status_code == 204

    assert student.get("/api/auth/me").status_code == 401
    assert login("20250123", "OldPassword1").status_code == 401
    assert login("20250123", "NewPassword1").status_code == 200
    assert admin.get("/api/auth/me").status_code == 200


def test_admin_password_creates_account_and_blocks_registration(admin):
    pk = add_student(admin)
    assert (
        admin.put(f"/api/admin/students/{pk}/password", json={"password": "NewPassword1"}).status_code
        == 204
    )
    assert admin.get("/api/admin/students").json()[0]["is_registered"] is True
    assert login("20250123", "NewPassword1").status_code == 200
    assert register_student(new_client()).status_code == 409


def test_set_password_validation_and_permissions(admin):
    pk = add_student(admin)
    url = f"/api/admin/students/{pk}/password"
    assert admin.put(url, json={"password": "short"}).status_code == 422
    assert admin.put("/api/admin/students/9999/password", json={"password": "NewPassword1"}).status_code == 404

    assert new_client().put(url, json={"password": "NewPassword1"}).status_code == 401
    student = new_client()
    csrf = register_student(student).json()["csrf_token"]
    response = student.put(url, json={"password": "NewPassword1"}, headers={"X-CSRF-Token": csrf})
    assert response.status_code == 403
    assert admin.put(url, json={"password": "NewPassword1"}, headers={"X-CSRF-Token": "bad"}).status_code == 403
    assert login("20250123", "Password123").status_code == 200


def test_student_login_is_throttled_until_admin_sets_password(admin):
    pk = add_student(admin)
    add_student(admin, "20250124")
    register_student(new_client(), "20250123")
    register_student(new_client(), "20250124")

    for _ in range(MAX_ATTEMPTS):
        assert login("20250123", "wrong-password").status_code == 401
    blocked = login("20250123", "Password123")
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0
    assert login("20250124", "Password123").status_code == 200

    admin.put(f"/api/admin/students/{pk}/password", json={"password": "NewPassword1"})
    assert login("20250123", "NewPassword1").status_code == 200


def test_admin_login_is_throttled(client):
    def attempt(password):
        return client.post(
            "/api/auth/admin/login", json={"username": ADMIN_USERNAME, "password": password}
        ).status_code

    # A successful sign-in clears earlier mistakes.
    assert [attempt("wrong") for _ in range(MAX_ATTEMPTS - 1)] == [401] * (MAX_ATTEMPTS - 1)
    assert attempt(ADMIN_PASSWORD) == 200
    assert [attempt("wrong") for _ in range(MAX_ATTEMPTS)] == [401] * MAX_ATTEMPTS
    assert attempt(ADMIN_PASSWORD) == 429


@pytest.fixture
def behind_proxy(monkeypatch):
    monkeypatch.setattr(settings, "client_ip_header", "X-Real-IP")


def admin_login(password, *addresses, **extra_headers):
    headers = [("X-Real-IP", address) for address in addresses] + list(extra_headers.items())
    return new_client().post(
        "/api/auth/admin/login",
        json={"username": ADMIN_USERNAME, "password": password},
        headers=headers,
    ).status_code


def test_stranger_is_limited_without_locking_out_the_admin(behind_proxy):
    guesses = [admin_login("wrong", "203.0.113.9") for _ in range(MAX_ATTEMPTS + 5)]
    assert guesses == [401] * MAX_ATTEMPTS + [429] * 5
    # Even a correct guess is refused, and the admin signing in does not reset the stranger.
    assert admin_login(ADMIN_PASSWORD, "203.0.113.9") == 429
    assert admin_login(ADMIN_PASSWORD, "198.51.100.7") == 200
    assert admin_login(ADMIN_PASSWORD, "203.0.113.9") == 429


def test_client_cannot_escape_the_limit_with_forged_addresses(behind_proxy):
    # The proxy sets X-Real-IP; other address headers are the client's own claims.
    for i in range(MAX_ATTEMPTS):
        assert admin_login("wrong", "203.0.113.9", **{"X-Forwarded-For": f"10.0.0.{i}"}) == 401
    assert admin_login("wrong", "203.0.113.9", **{"X-Forwarded-For": "10.9.9.9"}) == 429

    # Repeated, listed or malformed values all count against the connection itself.
    odd = [("192.0.2.1", "203.0.113.9"), ("192.0.2.2, 203.0.113.9",), ("nonsense",), ()]
    for i in range(MAX_ATTEMPTS):
        assert admin_login("wrong", *odd[i % len(odd)]) == 401
    assert [admin_login("wrong", *value) for value in odd] == [429] * len(odd)


def test_address_header_is_ignored_unless_configured():
    for i in range(MAX_ATTEMPTS):
        assert admin_login("wrong", f"203.0.113.{i}") == 401
    assert admin_login("wrong", "198.51.100.7") == 429


def test_ipv6_network_counts_as_one_client(behind_proxy):
    for i in range(MAX_ATTEMPTS):
        assert admin_login("wrong", f"2001:db8:0:1::{i + 1:x}") == 401
    assert admin_login("wrong", "2001:db8:0:1:ffff::1") == 429
    assert admin_login(ADMIN_PASSWORD, "2001:db8:0:2::1") == 200


def test_railway_client_address_header_is_detected():
    assert Settings(railway_environment_id="x").trusted_client_ip_header == "X-Real-IP"
    assert Settings(client_ip_header="", railway_environment_id="").trusted_client_ip_header is None
    assert Settings(vercel="1").trusted_client_ip_header == "X-Real-IP"
    assert Settings(vercel="1", environment="development").is_production
    configured = Settings(client_ip_header="CF-Connecting-IP", railway_environment_id="x")
    assert configured.trusted_client_ip_header == "CF-Connecting-IP"


def test_values_postgres_cannot_store_are_bad_requests(admin):
    nul_login = new_client().post(
        "/api/auth/student/login", json={"student_id": "a\x00b", "password": "x"}
    )
    assert nul_login.status_code == 400
    assert admin.get("/api/admin/students", params={"search": "\x00"}).status_code == 400
    assert admin.delete("/api/admin/students/99999999999999").status_code == 400


@pytest.mark.parametrize("chunked", [False, True])
def test_oversized_body_is_rejected_before_authentication(client, chunked):
    boundary = "x"
    head = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.csv"\r\n\r\n'
    ).encode()
    block = b"x" * (1024 * 1024)

    def stream():
        yield head
        for _ in range(8):
            yield block
        yield f"\r\n--{boundary}--\r\n".encode()

    response = client.post(
        "/api/admin/students/import/preview",
        content=stream() if chunked else b"".join(stream()),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    assert response.status_code == 413


def test_cli_password_reset_revokes_admin_sessions(admin, monkeypatch):
    monkeypatch.setenv("ADMIN_PASSWORD", "AnotherPass123!")
    assert cli.main(["create-admin", "--username", ADMIN_USERNAME, "--reset-password"]) == 0
    assert admin.get("/api/auth/me").status_code == 401
