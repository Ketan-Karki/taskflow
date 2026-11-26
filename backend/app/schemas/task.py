from datetime import date, datetime
from enum import StrEnum

from pydantic import BaseModel, Field, field_validator

from app.models import TaskPriority, TaskStatus
from app.schemas.common import ORMModel
from app.schemas.user import UserBrief


def _strip_title(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        raise ValueError("Title cannot be blank")
    return value


def _strip_optional(value: str | None) -> str | None:
    if value is None:
        return None
    return value.strip() or None


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10000)
    status: TaskStatus = TaskStatus.TODO
    priority: TaskPriority = TaskPriority.MEDIUM
    due_date: date | None = None
    assignee_id: int | None = None

    _title = field_validator("title")(_strip_title)
    _description = field_validator("description")(_strip_optional)


class TaskUpdate(BaseModel):
    """PATCH semantics: only fields present in the body change. Send null to clear."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10000)
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    due_date: date | None = None
    assignee_id: int | None = None

    _title = field_validator("title")(_strip_title)
    _description = field_validator("description")(_strip_optional)

    @field_validator("status", "priority", "title")
    @classmethod
    def not_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("Cannot be null")
        return value


class TaskPermissions(BaseModel):
    can_update: bool
    can_delete: bool
    can_complete: bool


class TaskRead(ORMModel):
    id: int
    project_id: int
    project_name: str
    title: str
    description: str | None
    status: TaskStatus
    priority: TaskPriority
    due_date: date | None
    is_overdue: bool
    assignee: UserBrief | None
    created_by: UserBrief
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    permissions: TaskPermissions


class TaskSort(StrEnum):
    CREATED_DESC = "-created_at"
    CREATED_ASC = "created_at"
    DUE_ASC = "due_date"
    DUE_DESC = "-due_date"
    PRIORITY_DESC = "-priority"
    PRIORITY_ASC = "priority"
    UPDATED_DESC = "-updated_at"


class TaskFilters(BaseModel):
    project_id: int | None = None
    status: list[TaskStatus] | None = None
    priority: list[TaskPriority] | None = None
    assignee_id: int | None = None
    unassigned: bool = False
    search: str | None = Field(default=None, max_length=100)
    overdue: bool = False
    sort: TaskSort = TaskSort.CREATED_DESC
