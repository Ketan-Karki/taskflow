"""The building blocks policies are written with.

A condition is a named predicate over (subject, resource). Policies in
policies.yaml combine them with all / any / not; they never contain code.

A condition can also provide a SQL form. Policies used to *list* resources
(project:view, task:view) are compiled to a WHERE clause from these, so a list
endpoint returns exactly the rows the per-item check would allow, with
correct pagination and totals, in one query.
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import ColumnElement, select, true

from app.models import Project, ProjectMember, Task, TaskStatus, User

Check = Callable[[User, Any], bool]
SqlBuilder = Callable[[User], ColumnElement[bool]]


@dataclass(frozen=True)
class Condition:
    name: str
    check: Check
    message: str
    # Model class -> function building the equivalent SQL predicate.
    sql: dict[type, SqlBuilder] = field(default_factory=dict)


REGISTRY: dict[str, Condition] = {}


def condition(name: str, message: str, sql: dict[type, SqlBuilder] | None = None):
    def register(fn: Check) -> Check:
        if name in REGISTRY:
            raise ValueError(f"Condition {name!r} registered twice")
        REGISTRY[name] = Condition(name=name, check=fn, message=message, sql=sql or {})
        return fn

    return register


def _project_of(resource: Any) -> Project:
    if isinstance(resource, Project):
        return resource
    if isinstance(resource, Task):
        return resource.project
    raise TypeError(f"Cannot resolve a project from {type(resource).__name__}")


def _require_task(resource: Any) -> Task:
    if not isinstance(resource, Task):
        raise TypeError(f"Condition expects a Task, got {type(resource).__name__}")
    return resource


def _member_project_ids(user: User):
    return select(ProjectMember.project_id).where(ProjectMember.user_id == user.id)


# --- Subject / relationship conditions ---------------------------------------------


@condition("authenticated", "You must be signed in", sql={Project: lambda u: true()})
def authenticated(subject: User, resource: Any) -> bool:
    return subject is not None


@condition(
    "actor_is_project_member",
    "You are not a member of this project",
    sql={
        Project: lambda u: Project.id.in_(_member_project_ids(u)),
        Task: lambda u: Task.project_id.in_(_member_project_ids(u)),
    },
)
def actor_is_project_member(subject: User, resource: Any) -> bool:
    return subject.id in _project_of(resource).member_ids


@condition(
    "actor_is_project_owner",
    "Only the project owner can do this",
    sql={
        Project: lambda u: Project.owner_id == u.id,
        Task: lambda u: Task.project.has(Project.owner_id == u.id),
    },
)
def actor_is_project_owner(subject: User, resource: Any) -> bool:
    return _project_of(resource).owner_id == subject.id


@condition(
    "actor_is_task_creator",
    "You did not create this task",
    sql={Task: lambda u: Task.created_by_id == u.id},
)
def actor_is_task_creator(subject: User, resource: Any) -> bool:
    return _require_task(resource).created_by_id == subject.id


@condition(
    "actor_is_task_assignee",
    "This task is not assigned to you",
    sql={Task: lambda u: Task.assignee_id == u.id},
)
def actor_is_task_assignee(subject: User, resource: Any) -> bool:
    return _require_task(resource).assignee_id == subject.id


# --- Resource state conditions -----------------------------------------------------


@condition("task_status_is_todo", "Only tasks in Todo can be deleted")
def task_status_is_todo(subject: User, resource: Any) -> bool:
    return _require_task(resource).status == TaskStatus.TODO


@condition("task_has_assignee", "A task needs an assignee before it can be completed")
def task_has_assignee(subject: User, resource: Any) -> bool:
    return _require_task(resource).assignee_id is not None


REQUIRED_TASK_FIELDS = ("title", "description", "due_date", "priority")


@condition(
    "task_required_fields_complete",
    "Title, description, priority and due date are required before completing a task",
)
def task_required_fields_complete(subject: User, resource: Any) -> bool:
    task = _require_task(resource)
    for field_name in REQUIRED_TASK_FIELDS:
        value = getattr(task, field_name)
        if value is None or (isinstance(value, str) and not value.strip()):
            return False
    return True
