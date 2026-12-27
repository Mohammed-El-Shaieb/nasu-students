"""Server-side session helpers backed by the user_sessions table."""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.models import PortalSetting, User, UserSession
from app.security import hash_token, new_csrf_token, new_session_token


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _unauthorized(detail: str = "Authentication required.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Session"},
    )


def start_session(db: Session, user: User, request: Request, response: Response) -> str:
    """Create a fresh server-side session, replace any existing cookie, and set the cookie."""
    old_token = request.cookies.get(settings.session_cookie_name)
    if old_token:
        old = db.scalar(
            select(UserSession).where(UserSession.token_hash == hash_token(old_token))
        )
        if old is not None:
            db.delete(old)

    now = _now()
    raw_token = new_session_token()
    csrf_token = new_csrf_token()
    absolute = timedelta(hours=settings.session_absolute_hours)
    db.add(
        UserSession(
            token_hash=hash_token(raw_token),
            csrf_token=csrf_token,
            user_id=user.id,
            created_at=now,
            last_seen_at=now,
            expires_at=now + absolute,
        )
    )
    db.commit()

    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        max_age=int(absolute.total_seconds()),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )
    return csrf_token


def end_session(db: Session, request: Request, response: Response) -> None:
    raw_token = request.cookies.get(settings.session_cookie_name)
    if raw_token:
        session = db.scalar(
            select(UserSession).where(UserSession.token_hash == hash_token(raw_token))
        )
        if session is not None:
            db.delete(session)
            db.commit()
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )


def load_session(request: Request, db: Session) -> UserSession:
    """Return the active session for the request or raise 401 (enforcing idle expiry)."""
    raw_token = request.cookies.get(settings.session_cookie_name)
    if not raw_token:
        raise _unauthorized()

    session = db.scalar(
        select(UserSession)
        .options(joinedload(UserSession.user))
        .where(UserSession.token_hash == hash_token(raw_token))
    )
    if session is None:
        raise _unauthorized()

    now = _now()
    idle_deadline = session.last_seen_at + timedelta(minutes=settings.session_idle_minutes)
    if now >= session.expires_at or now >= idle_deadline:
        # Expired sessions are destroyed server-side.
        db.delete(session)
        db.commit()
        raise _unauthorized("Your session has expired. Please sign in again.")

    # Student access can be switched off by the administrator at any moment; any
    # surviving student session is rejected while student sign-in is disabled.
    if session.user.role == "student":
        portal = db.get(PortalSetting, 1)
        if portal is not None and not portal.student_login_enabled:
            db.delete(session)
            db.commit()
            raise _unauthorized("Student sign-in is currently disabled by the administrator.")

    # Sliding idle window. Avoid a write on every single request.
    if now - session.last_seen_at > timedelta(seconds=15):
        session.last_seen_at = now
        db.commit()

    return session
