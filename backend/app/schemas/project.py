from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models import ProjectStatus
from app.schemas.common import ORMModel
from app.schemas.user import UserBrief


def _strip_required(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        raise ValueError("Cannot be blank")
    return value


def _strip_optional(value: str | None) -> str | None:
    if value is None:
        return None
    return value.strip() or None


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=5000)

    _name = field_validator("name")(_strip_required)
    _description = field_validator("description")(_strip_optional)


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=5000)
    status: ProjectStatus | None = None

    _name = field_validator("name")(_strip_required)
    _description = field_validator("description")(_strip_optional)


class TaskCounts(BaseModel):
    total: int = 0
    todo: int = 0
    in_progress: int = 0
    completed: int = 0


class ProjectPermissions(BaseModel):
    can_update: bool
    can_delete: bool
    can_manage_members: bool
    can_create_tasks: bool


class ProjectRead(ORMModel):
    id: int
    name: str
    description: str | None
    status: ProjectStatus
    owner: UserBrief
    member_count: int
    task_counts: TaskCounts
    permissions: ProjectPermissions
    created_at: datetime
    updated_at: datetime


class MemberAdd(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str) -> str:
        return value.strip().lower()


class MemberRead(BaseModel):
    user: UserBrief
    is_owner: bool
    joined_at: datetime


class ActivityRead(ORMModel):
    id: int
    project_id: int
    task_id: int | None
    actor: UserBrief | None
    verb: str
    payload: dict
    created_at: datetime
