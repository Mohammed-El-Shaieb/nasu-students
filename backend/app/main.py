import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.exc import DataError

from app.body_limit import BodyLimitMiddleware
from app.config import settings
from app.database import SessionLocal
from app.migrate import upgrade_database
from app.routers import (
    admin_grades,
    admin_registration_codes,
    admin_settings,
    admin_students,
    auth,
    student,
)
from app.services.admins import ensure_bootstrap_admin

logger = logging.getLogger("classgrades")


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Elsewhere the start command applies migrations; Vercel has no such command.
    if settings.vercel:
        upgrade_database()
    # Optional first-boot admin seeding from environment variables. Existing admins
    # are never modified, and no public admin registration exists.
    if settings.admin_username and settings.admin_password:
        db = SessionLocal()
        try:
            created = ensure_bootstrap_admin(db, settings.admin_username, settings.admin_password)
            if created:
                logger.info("Bootstrapped initial administrator account '%s'.", settings.admin_username.strip().lower())
        except ValueError as exc:
            logger.warning("Skipped bootstrap admin: %s", exc)
        finally:
            db.close()
    yield


app = FastAPI(
    title="NASU Students API",
    version="1.0.0",
    docs_url=None if settings.is_production else "/api/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/api/openapi.json",
    lifespan=lifespan,
)

_FIELD_LABELS = {
    "student_id": "Student ID",
    "full_name": "Full Name",
    "registration_code": "Registration code",
    "password": "Password",
    "confirm_password": "Confirm Password",
    "username": "Username",
    "subject_name": "Subject name",
    "activity_name": "Activity name",
    "max_grade": "Maximum grade",
    "file": "File",
}


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _: Request, exc: RequestValidationError
) -> JSONResponse:
    errors = exc.errors()
    if not errors:
        return JSONResponse(status_code=422, content={"detail": "Invalid request."})
    first = errors[0]
    raw_message = str(first.get("msg", "Invalid value"))
    if raw_message.startswith("Value error, "):
        raw_message = raw_message[len("Value error, ") :]
    location = [str(part) for part in first.get("loc", ()) if part not in ("body", "query", "path")]
    field = location[-1] if location else ""
    label = _FIELD_LABELS.get(field, field.replace("_", " ").title() if field else "")
    message = raw_message
    if "Field required" in raw_message:
        message = f"{label or 'This field'} is required."
    elif raw_message.startswith("String should have at least"):
        message = f"{label}: {raw_message[0].lower() + raw_message[1:]}."
    elif raw_message.startswith("String should have at most"):
        message = f"{label}: {raw_message[0].lower() + raw_message[1:]}."
    elif raw_message.startswith("Input should be a valid"):
        message = f"{label or 'Value'}: {raw_message[0].lower() + raw_message[1:]}."
    return JSONResponse(status_code=422, content={"detail": message})


@app.exception_handler(DataError)
async def data_error_handler(_: Request, exc: DataError) -> JSONResponse:
    """Values PostgreSQL cannot store (NUL characters, out-of-range ids) are bad input."""
    return JSONResponse(status_code=400, content={"detail": "The request contains an invalid value."})


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled server error", exc_info=exc)
    return JSONResponse(
        status_code=500, content={"detail": "Something went wrong on the server. Please try again."}
    )


# 1 MB of headroom so files just over the limit still get the friendlier upload message.
app.add_middleware(BodyLimitMiddleware, max_bytes=(settings.max_upload_mb + 1) * 1024 * 1024)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/api"):
        response.headers.setdefault("Cache-Control", "no-store")
    if settings.is_production:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


app.include_router(auth.router)
app.include_router(student.router)
app.include_router(admin_students.router)
app.include_router(admin_registration_codes.router)
app.include_router(admin_grades.router)
app.include_router(admin_settings.router)


@app.get("/api/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_frontend(full_path: str):
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not Found")

    dist = settings.frontend_dist_path
    index = dist / "index.html"
    if not index.is_file():
        raise HTTPException(
            status_code=404,
            detail="Frontend build not found. Run 'npm run build' inside frontend/.",
        )

    if full_path:
        candidate = (dist / full_path).resolve()
        try:
            candidate.relative_to(dist.resolve())
        except ValueError:
            candidate = None
        if candidate is not None and candidate.is_file():
            return FileResponse(candidate)
    return FileResponse(index)
