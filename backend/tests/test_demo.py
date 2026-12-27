import pytest
from sqlalchemy import text

from app.database import SessionLocal
from app.services.demo import ADMIN_PASSWORD, STUDENT_PASSWORD, seed_demo
from tests.conftest import new_client


def test_demo_accounts_can_sign_in_and_existing_data_is_refused():
    with SessionLocal() as db:
        with pytest.raises(ValueError, match="already has data"):
            seed_demo(db)  # the test setup has created an admin
        db.execute(text("DELETE FROM users"))
        db.commit()
        assert "20250123" in seed_demo(db)

    admin = new_client().post(
        "/api/auth/admin/login", json={"username": "admin", "password": ADMIN_PASSWORD}
    )
    assert admin.status_code == 200, admin.text

    student = new_client()
    response = student.post(
        "/api/auth/student/login", json={"student_id": "20250123", "password": STUDENT_PASSWORD}
    )
    assert response.status_code == 200, response.text
    assert student.get("/api/student/grades").json()[0]["activities"][0]["grade"] == 8.0
