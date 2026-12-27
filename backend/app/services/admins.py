from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import User
from app.security import hash_password


def normalize_admin_username(username: str) -> str:
    return str(username or "").strip().lower()


def create_admin(db: Session, username: str, password: str) -> User:
    name = normalize_admin_username(username)
    if not name:
        raise ValueError("Admin username is required.")
    if len(name) > 80:
        raise ValueError("Admin username must be 80 characters or fewer.")
    if len(password) < 8:
        raise ValueError("Admin password must be at least 8 characters.")

    admin = User(
        username=name,
        password_hash=hash_password(password),
        role="admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def ensure_bootstrap_admin(db: Session, username: str, password: str) -> bool:
    """Create the initial admin from environment variables if no admin exists yet.

    Returns True when an admin was created. Existing admins are never modified.
    """
    existing = db.scalar(select(User.id).where(User.role == "admin").limit(1))
    if existing is not None:
        return False
    try:
        create_admin(db, username, password)
    except IntegrityError:  # another copy of the app starting at the same time was first
        db.rollback()
        return False
    return True


def admin_username_exists(db: Session, username: str, exclude_id: int | None = None) -> bool:
    stmt = select(User.id).where(
        User.role == "admin", func.lower(User.username) == normalize_admin_username(username)
    )
    if exclude_id is not None:
        stmt = stmt.where(User.id != exclude_id)
    return db.scalar(stmt) is not None
