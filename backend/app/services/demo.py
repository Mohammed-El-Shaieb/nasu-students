"""Sample data for trying the portal on a developer's own computer.

The passwords below are public, so this refuses to run against anything but an empty
database on the same machine, and never in production.
"""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Activity, Grade, Student, Subject, User
from app.security import hash_password

# "db" is the database container in docker-compose.demo.yml.
LOCAL_HOSTS = {None, "", "localhost", "127.0.0.1", "::1", "db"}

ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "demo-admin"
STUDENT_PASSWORD = "demo-student"

# (Student ID, name, account state)
STUDENTS = [
    ("20250123", "Mohamed Mostafa Ahmed", "registered"),
    ("20250124", "Sara Ali Hassan", "registered"),
    ("20250125", "Abdelrahman Mahmoud Abdelaziz Ibrahim", "not registered"),
    ("20250126", "Omar Khaled", "registered"),
    ("20250127", "Nour El-Din Khaled", "not registered"),
    ("20250128", "Mariam Youssef", "registered"),
    ("20250129", "Youssef Tarek", "registered"),
    ("00125", "Nour Hassan", "not registered"),
]

# Subject -> (activity, maximum, grades in the order of STUDENTS; None is not published)
SUBJECTS = {
    "Database Management Systems": [
        ("Quiz 1", 10, [8, 7, 9, 9.5, 6, 10, 7.5, 8]),
        ("Lab one", 10, [9.5, 10, 8, 7, 9, 9, 8.5, None]),
        ("Midterm", 30, [24, 27, 21.5, 19, 25, 29, 22, 26]),
        ("Quiz 2", 10, []),
        ("Project", 20, []),
    ],
    "Object Oriented Programming": [
        ("Assignment 1", 10, [10, 9, 10, 8, 7.5, 10, 9, 9]),
        ("Lab exam", 20, [17, 18.5, 15, 16, 12, 20, 14, 19]),
        ("Midterm", 30, []),
    ],
    "Discrete Mathematics": [
        ("Quiz 1", 10, [6, 8, 7, 5, 9, 9.5, 6.5, 7]),
        ("Quiz 2", 10, [7.5, 8.5, 8, None, 9, 10, 7, 6]),
        ("Sheet 3", 5, [5, 4.5, 5, 4, 3.5, 5, 4, 5]),
        ("Midterm", 30, [21, 25, 23, 17, 26, 28.5, 20, 22]),
    ],
}


def seed_demo(db: Session) -> str:
    """Create the sample data and return a summary of how to sign in."""
    if settings.is_production or db.get_bind().url.host not in LOCAL_HOSTS:
        raise ValueError("Sample data can only be added to a database on this computer.")
    for model in (User, Student, Subject):
        if db.scalar(select(model.id).limit(1)) is not None:
            raise ValueError("The database already has data in it. Use a new, empty one.")

    now = datetime.now(timezone.utc)
    lines = [
        f"Administrator: {ADMIN_USERNAME} / {ADMIN_PASSWORD}",
        f"Every registered student's password: {STUDENT_PASSWORD}",
        "",
    ]

    db.add(User(username=ADMIN_USERNAME, password_hash=hash_password(ADMIN_PASSWORD), role="admin"))
    for student_id, name, state in STUDENTS:
        student = Student(student_id=student_id, full_name=name)
        db.add(student)
        db.flush()
        if state == "registered":
            db.add(
                User(
                    student_id=student_id,
                    password_hash=hash_password(STUDENT_PASSWORD),
                    role="student",
                )
            )
        lines.append(f"{student_id:<10} {name:<40} {state}")

    # Lists are ordered by creation time, so give each item its own.
    created_at = now
    for subject_name, activities in SUBJECTS.items():
        created_at += timedelta(milliseconds=1)
        subject = Subject(subject_name=subject_name, created_at=created_at)
        db.add(subject)
        db.flush()
        for activity_name, max_grade, grades in activities:
            created_at += timedelta(milliseconds=1)
            activity = Activity(
                subject_id=subject.id,
                activity_name=activity_name,
                max_grade=Decimal(max_grade),
                created_at=created_at,
            )
            db.add(activity)
            db.flush()
            for (student_id, _, _), grade in zip(STUDENTS, grades):
                if grade is not None:
                    db.add(
                        Grade(
                            student_id=student_id,
                            activity_id=activity.id,
                            grade=Decimal(str(grade)),
                            updated_at=now,
                        )
                    )
    db.commit()
    return "\n".join(lines)
