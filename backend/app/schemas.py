from decimal import Decimal

from pydantic import BaseModel, field_validator, model_validator

from app.validators import (
    parse_max_grade,
    validate_entity_name,
    validate_full_name,
    validate_student_id,
)


class RegisterIn(BaseModel):
    student_id: str
    registration_code: str
    password: str
    confirm_password: str

    @field_validator("student_id")
    @classmethod
    def check_student_id(cls, value: str) -> str:
        return validate_student_id(value)

    @field_validator("registration_code")
    @classmethod
    def check_registration_code(cls, value: str) -> str:
        text = value.strip()
        if not text:
            raise ValueError("Registration code is required.")
        if len(text) > 50:
            raise ValueError("Registration code must be 50 characters or fewer.")
        return text

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        if not value:
            raise ValueError("Password is required.")
        if len(value) < 8:
            raise ValueError("Password must be at least 8 characters.")
        if len(value) > 128:
            raise ValueError("Password must be 128 characters or fewer.")
        return value

    @model_validator(mode="after")
    def check_password_confirmation(self) -> "RegisterIn":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class StudentLoginIn(BaseModel):
    student_id: str
    password: str

    @field_validator("student_id")
    @classmethod
    def check_student_id(cls, value: str) -> str:
        text = str(value or "").strip()
        if not text:
            raise ValueError("Student ID is required.")
        return text

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        if not value:
            raise ValueError("Password is required.")
        return value


class AdminLoginIn(BaseModel):
    username: str
    password: str

    @field_validator("username")
    @classmethod
    def check_username(cls, value: str) -> str:
        text = str(value or "").strip().lower()
        if not text:
            raise ValueError("Username is required.")
        return text

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        if not value:
            raise ValueError("Password is required.")
        return value


class RegistrationCodesIn(BaseModel):
    replace_active: bool = False


class PortalSettingsIn(BaseModel):
    student_login_enabled: bool
    student_registration_enabled: bool


class StudentIn(BaseModel):
    student_id: str
    full_name: str

    @field_validator("student_id")
    @classmethod
    def check_student_id(cls, value: str) -> str:
        return validate_student_id(value)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        return validate_full_name(value)


class SubjectIn(BaseModel):
    subject_name: str

    @field_validator("subject_name")
    @classmethod
    def check_subject_name(cls, value: str) -> str:
        return validate_entity_name(value, label="Subject name")


class ActivityCreateIn(BaseModel):
    activity_name: str
    max_grade: Decimal

    @field_validator("activity_name")
    @classmethod
    def check_activity_name(cls, value: str) -> str:
        return validate_entity_name(value, label="Activity name")

    @field_validator("max_grade", mode="before")
    @classmethod
    def check_max_grade(cls, value: object) -> Decimal:
        return parse_max_grade(value)


class ActivityUpdateIn(BaseModel):
    activity_name: str | None = None
    max_grade: Decimal | None = None

    @field_validator("activity_name")
    @classmethod
    def check_activity_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return validate_entity_name(value, label="Activity name")

    @field_validator("max_grade", mode="before")
    @classmethod
    def check_max_grade(cls, value: object) -> Decimal | None:
        if value is None:
            return None
        return parse_max_grade(value)

    @model_validator(mode="after")
    def check_any_change(self) -> "ActivityUpdateIn":
        if self.activity_name is None and self.max_grade is None:
            raise ValueError("Provide an activity name or a maximum grade to update.")
        return self
