"""Shared normalisation and validation helpers used by API schemas and imports."""

import re
from decimal import Decimal, InvalidOperation

STUDENT_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,49}$")
TWO_PLACES = Decimal("0.01")
MAX_NUMERIC_GRADE = Decimal("999999.99")

_WHITESPACE = re.compile(r"\s+")


LEVELS = (1, 2, 3, 4)
_LEVEL_TEXT = re.compile(r"^(?:level\s*)?([1-4])$", re.IGNORECASE)


def parse_level(value: str) -> int:
    """Read a level from a spreadsheet cell such as "2" or "Level 2"."""
    match = _LEVEL_TEXT.fullmatch(value.strip())
    if match is None:
        raise ValueError("Level must be 1, 2, 3 or 4.")
    return int(match.group(1))


def normalize_full_name(value: str) -> str:
    return _WHITESPACE.sub(" ", str(value or "").strip())


def clean_text(value: object) -> str:
    """Turn a spreadsheet cell into trimmed text without numeric artefacts."""
    if value is None:
        return ""
    # numpy / pandas scalars
    try:
        import pandas as pd

        if pd.isna(value):
            return ""
    except (TypeError, ValueError):
        pass
    if isinstance(value, bool):
        return str(value)
    if isinstance(value, float):
        if value.is_integer():
            return str(int(value))
        return format(value, "f").rstrip("0").rstrip(".")
    text = str(value).strip()
    # Excel sometimes hands back whole numbers as text ending in ".0"
    if re.fullmatch(r"\d+\.0", text):
        text = text[:-2]
    return text


def validate_student_id(value: str) -> str:
    text = str(value or "").strip()
    if not text:
        raise ValueError("Student ID is required.")
    if not STUDENT_ID_PATTERN.fullmatch(text):
        raise ValueError(
            "Student ID must be 1-50 characters and may only contain letters, "
            "numbers, dots, underscores, and hyphens."
        )
    return text


def validate_password(value: str) -> str:
    if not value:
        raise ValueError("Password is required.")
    if len(value) < 8:
        raise ValueError("Password must be at least 8 characters.")
    if len(value) > 128:
        raise ValueError("Password must be 128 characters or fewer.")
    return value


def validate_full_name(value: str) -> str:
    text = normalize_full_name(value)
    if not text:
        raise ValueError("Full name is required.")
    if len(text) > 200:
        raise ValueError("Full name must be 200 characters or fewer.")
    return text


def validate_entity_name(value: str, *, label: str, max_length: int = 120) -> str:
    text = normalize_full_name(value)
    if not text:
        raise ValueError(f"{label} is required.")
    if len(text) > max_length:
        raise ValueError(f"{label} must be {max_length} characters or fewer.")
    return text


def parse_max_grade(value: object) -> Decimal:
    if value is None or (isinstance(value, str) and not value.strip()):
        raise ValueError("Maximum grade is required.")
    try:
        number = Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        raise ValueError("Maximum grade must be a number.") from None
    if not number.is_finite():
        raise ValueError("Maximum grade must be a number.")
    if number <= 0:
        raise ValueError("Maximum grade must be greater than 0.")
    if number > MAX_NUMERIC_GRADE:
        raise ValueError("Maximum grade is too large.")
    if number != number.quantize(TWO_PLACES):
        raise ValueError("Maximum grade can have at most 2 decimal places.")
    return number.quantize(TWO_PLACES)


def decimal_text(value: Decimal | float | int) -> str:
    """Format a decimal without trailing zeros (8.50 -> 8.5, 10.00 -> 10)."""
    number = Decimal(str(value)).quantize(TWO_PLACES)
    text = format(number, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text or "0"


def decimal_number(value: Decimal | float | int) -> float:
    return float(Decimal(str(value)).quantize(TWO_PLACES))
