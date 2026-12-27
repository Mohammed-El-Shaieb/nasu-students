"""Applies database migrations from inside the app, for hosts without a start command."""

from alembic import command
from alembic.config import Config

from app.config import BACKEND_DIR


def upgrade_database() -> None:
    # No .ini file here, so the app's own logging setup is left alone.
    config = Config()
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    command.upgrade(config, "head")
