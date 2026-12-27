"""Global student-access switches (singleton portal_settings row)."""

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import PortalSetting, User, UserSession, utcnow

SETTINGS_ID = 1


def get_portal_settings(db: Session) -> PortalSetting:
    """Return the singleton settings row, creating it with defaults if missing."""
    row = db.get(PortalSetting, SETTINGS_ID)
    if row is not None:
        return row

    row = PortalSetting(
        id=SETTINGS_ID,
        student_login_enabled=True,
        student_registration_enabled=True,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        # Another request created it first.
        db.rollback()
        row = db.get(PortalSetting, SETTINGS_ID)
        if row is not None:
            return row
        raise
    db.refresh(row)
    return row


def update_portal_settings(
    db: Session,
    *,
    student_login_enabled: bool,
    student_registration_enabled: bool,
) -> tuple[PortalSetting, int]:
    """Persist the switches. Disabling student sign-in revokes every student session.

    Returns the updated row and the number of student sessions that were revoked.
    """
    row = get_portal_settings(db)
    row.student_login_enabled = student_login_enabled
    row.student_registration_enabled = student_registration_enabled
    row.updated_at = utcnow()

    revoked = 0
    if not student_login_enabled:
        student_user_ids = select(User.id).where(User.role == "student")
        result = db.execute(
            delete(UserSession).where(UserSession.user_id.in_(student_user_ids))
        )
        revoked = int(result.rowcount or 0)

    db.commit()
    db.refresh(row)
    return row, revoked
