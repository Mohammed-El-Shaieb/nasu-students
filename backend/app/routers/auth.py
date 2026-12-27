import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.client_ip import client_ip
from app.config import settings
from app.database import get_db
from app.deps import get_session_ctx
from app.models import Student, User, UserSession
from app.schemas import AdminLoginIn, LoginIn, RegisterIn, StudentLoginIn
from app.security import hash_password, hash_token, verify_dummy_password, verify_password
from app.services.admins import admin_username_exists
from app.services.login_throttle import clear_attempts, register_attempt
from app.services.portal import get_portal_settings
from app.services.sessions import end_session, start_session

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _student_user_payload(user: User, student: Student) -> dict[str, object]:
    return {
        "role": "student",
        "student_id": student.student_id,
        "full_name": student.full_name,
        "level": student.level,
    }


def student_login_disabled_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Student sign-in is currently disabled by the administrator.",
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_student(
    payload: RegisterIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    portal = get_portal_settings(db)
    if not portal.student_registration_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student registration is currently closed by the administrator.",
        )

    student = db.scalar(select(Student).where(Student.student_id == payload.student_id))
    if student is None or not student.is_authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This Student ID is not authorized to register. Contact your class administrator.",
        )

    existing = db.scalar(select(User.id).where(User.student_id == student.student_id))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Student ID is already registered. Please sign in instead.",
        )

    # The class list decides. Without a level there, the student's own choice is kept.
    if student.level is None:
        student.level = payload.level
    elif student.level != payload.level:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={
                "detail": (
                    "The class list has a different level for this Student ID. "
                    "Check your ID and level, or ask your administrator."
                ),
                "field": "level",
            },
        )

    user = User(
        student_id=student.student_id,
        password_hash=hash_password(payload.password),
        role="student",
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Student ID is already registered. Please sign in instead.",
        ) from None

    csrf_token = start_session(db, user, request, response)
    return {**_student_user_payload(user, student), "csrf_token": csrf_token}


@router.post("/student/login")
def login_student(
    payload: StudentLoginIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    portal = get_portal_settings(db)
    if not portal.student_login_enabled:
        raise student_login_disabled_error()

    client = client_ip(request)
    register_attempt("student", payload.student_id, client)
    user = db.scalar(
        select(User).where(
            User.role == "student", User.student_id == payload.student_id
        )
    )
    if user is None:
        verify_dummy_password(payload.password)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Student ID or password.",
        )
    if not verify_password(user.password_hash, payload.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Student ID or password.",
        )

    student = db.scalar(select(Student).where(Student.student_id == user.student_id))
    if student is None or not student.is_authorized:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Student ID or password.",
        )

    clear_attempts("student", payload.student_id, client)
    csrf_token = start_session(db, user, request, response)
    return {**_student_user_payload(user, student), "csrf_token": csrf_token}


@router.post("/admin/login")
def login_admin(
    payload: AdminLoginIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    client = client_ip(request)
    register_attempt("admin", payload.username, client)
    user = db.scalar(
        select(User).where(User.role == "admin", User.username == payload.username)
    )
    if user is None:
        verify_dummy_password(payload.password)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )
    if not verify_password(user.password_hash, payload.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )

    clear_attempts("admin", payload.username, client)
    csrf_token = start_session(db, user, request, response)
    return {"role": "admin", "username": user.username, "csrf_token": csrf_token}


@router.post("/login")
def login(
    payload: LoginIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Sign in a student or an administrator from the same form.

    A Student ID wins over an identical administrator username. Failures read the same for
    both, so the form does not reveal which administrator usernames exist.
    """
    is_student = db.scalar(select(User.id).where(User.student_id == payload.identifier))
    if is_student is None and admin_username_exists(db, payload.identifier):
        admin = AdminLoginIn(username=payload.identifier, password=payload.password)
        try:
            return login_admin(admin, request, response, db)
        except HTTPException as exc:
            if exc.status_code != status.HTTP_401_UNAUTHORIZED:
                raise
            if not get_portal_settings(db).student_login_enabled:
                raise student_login_disabled_error() from None
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Student ID or password.",
            ) from None
    student = StudentLoginIn(student_id=payload.identifier, password=payload.password)
    return login_student(student, request, response, db)


@router.get("/portal-status")
def portal_status(db: Session = Depends(get_db)) -> dict[str, bool]:
    """Public switches so the sign-in and registration pages can explain closures."""
    portal = get_portal_settings(db)
    return {
        "student_login_enabled": portal.student_login_enabled,
        "student_registration_enabled": portal.student_registration_enabled,
    }


@router.get("/me")
def me(
    session: UserSession = Depends(get_session_ctx),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    user = session.user
    if user.role == "student":
        student = db.scalar(select(Student).where(Student.student_id == user.student_id))
        if student is None or not student.is_authorized:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required.",
            )
        return {**_student_user_payload(user, student), "csrf_token": session.csrf_token}
    return {"role": "admin", "username": user.username, "csrf_token": session.csrf_token}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> Response:
    raw_token = request.cookies.get(settings.session_cookie_name)
    if raw_token:
        session = db.scalar(
            select(UserSession).where(UserSession.token_hash == hash_token(raw_token))
        )
        if session is not None:
            provided = request.headers.get("x-csrf-token", "")
            if not provided or not secrets.compare_digest(provided, session.csrf_token):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Invalid or missing CSRF token.",
                )
    end_session(db, request, response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
