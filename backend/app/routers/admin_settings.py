from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin, require_admin_write
from app.models import PortalSetting
from app.schemas import PortalSettingsIn
from app.services.portal import get_portal_settings, update_portal_settings

router = APIRouter(prefix="/api/admin/settings", tags=["admin-settings"])


def _settings_payload(row: PortalSetting, revoked_sessions: int | None = None) -> dict[str, object]:
    payload: dict[str, object] = {
        "student_login_enabled": row.student_login_enabled,
        "student_registration_enabled": row.student_registration_enabled,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }
    if revoked_sessions is not None:
        payload["revoked_sessions"] = revoked_sessions
    return payload


@router.get("")
def read_portal_settings(
    _: object = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return _settings_payload(get_portal_settings(db))


@router.put("")
def change_portal_settings(
    payload: PortalSettingsIn,
    _: object = Depends(require_admin_write),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    row, revoked = update_portal_settings(
        db,
        student_login_enabled=payload.student_login_enabled,
        student_registration_enabled=payload.student_registration_enabled,
    )
    return _settings_payload(row, revoked_sessions=revoked)
