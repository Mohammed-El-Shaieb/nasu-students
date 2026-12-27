import secrets

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, UserSession
from app.services.sessions import load_session


def get_session_ctx(
    request: Request, db: Session = Depends(get_db)
) -> UserSession:
    return load_session(request, db)


def get_current_user(session: UserSession = Depends(get_session_ctx)) -> User:
    return session.user


def require_student(user: User = Depends(get_current_user)) -> User:
    if user.role != "student" or not user.student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student access required.",
        )
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    return user


def verify_csrf(request: Request, session: UserSession) -> None:
    provided = request.headers.get("x-csrf-token", "")
    if not provided or not secrets.compare_digest(provided, session.csrf_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or missing CSRF token.",
        )


def require_admin_write(
    request: Request,
    session: UserSession = Depends(get_session_ctx),
) -> User:
    if session.user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    verify_csrf(request, session)
    return session.user
