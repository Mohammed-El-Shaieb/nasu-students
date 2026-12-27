"""Command-line utilities for NASU Students.

Usage:
    python -m app.cli create-admin --username admin [--reset-password]
    python -m app.cli seed-demo        (local use only: sample accounts and grades)

The password is read from the ADMIN_PASSWORD environment variable when set;
otherwise you are prompted for it without echoing.
"""

import argparse
import getpass
import os
import sys

from sqlalchemy import delete, select

from app.database import SessionLocal
from app.models import User, UserSession
from app.security import hash_password
from app.services.admins import create_admin, normalize_admin_username
from app.services.demo import seed_demo


def _read_password() -> str:
    env_password = os.environ.get("ADMIN_PASSWORD")
    if env_password:
        return env_password
    password = getpass.getpass("Admin password (min 8 characters): ")
    if len(password) < 8:
        raise ValueError("Admin password must be at least 8 characters.")
    confirmation = getpass.getpass("Confirm password: ")
    if password != confirmation:
        raise ValueError("Passwords do not match.")
    return password


def command_create_admin(args: argparse.Namespace) -> int:
    username = normalize_admin_username(args.username)
    db = SessionLocal()
    try:
        existing = db.scalar(select(User).where(User.role == "admin", User.username == username))
        if existing is not None:
            if not args.reset_password:
                print(
                    f"Admin '{username}' already exists. Use --reset-password to change its password."
                )
                return 1
            password = _read_password()
            if len(password) < 8:
                raise ValueError("Admin password must be at least 8 characters.")
            existing.password_hash = hash_password(password)
            db.execute(delete(UserSession).where(UserSession.user_id == existing.id))
            db.commit()
            print(f"Password updated for admin '{username}'.")
            return 0
        password = _read_password()
        create_admin(db, username, password)
        print(f"Admin '{username}' created successfully.")
        return 0
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()


def command_seed_demo(_: argparse.Namespace) -> int:
    db = SessionLocal()
    try:
        print(seed_demo(db))
        return 0
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="NASU Students administration commands")
    subparsers = parser.add_subparsers(dest="command", required=True)

    create = subparsers.add_parser("create-admin", help="Create the primary admin account")
    create.add_argument("--username", required=True, help="Admin username")
    create.add_argument(
        "--reset-password",
        action="store_true",
        help="Reset the password if the admin already exists",
    )
    create.set_defaults(func=command_create_admin)

    demo = subparsers.add_parser(
        "seed-demo", help="Fill an empty local database with sample accounts and grades"
    )
    demo.set_defaults(func=command_seed_demo)

    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
