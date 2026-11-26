from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.authz import Action, authorize, get_policy_engine
from app.core.exceptions import BusinessRuleError, NotFoundError
from app.models import Project, Task, TaskStatus, User
from app.repositories.tasks import TaskRepository
from app.schemas.common import PageParams
from app.schemas.task import TaskCreate, TaskFilters, TaskPermissions, TaskRead, TaskUpdate
from app.schemas.user import UserBrief
from app.services.activity import record_activity
from app.services.projects import ProjectService


class TaskService:
    def __init__(self, db: Session, user: User) -> None:
        self.db = db
        self.user = user
        self.tasks = TaskRepository(db)

    # --- Queries ---------------------------------------------------------------------

    def get(self, task_id: int) -> Task:
        task = self.tasks.get(task_id)
        if task is None:
            raise NotFoundError("Task not found", code="TASK_NOT_FOUND")
        authorize(self.user, Action.TASK_VIEW, task)
        return task

    def read(self, task_id: int) -> TaskRead:
        return self.to_read(self.get(task_id))

    def list_page(self, filters: TaskFilters, page: PageParams) -> tuple[list[TaskRead], int]:
        if filters.project_id is not None:
            ProjectService(self.db, self.user).get(filters.project_id)  # 404 if not visible
        tasks, total = self.tasks.list_visible(self.user, filters, page)
        return [self.to_read(t) for t in tasks], total

    # --- Commands --------------------------------------------------------------------

    def create(self, project_id: int, data: TaskCreate) -> TaskRead:
        project = ProjectService(self.db, self.user).get(project_id)
        authorize(self.user, Action.TASK_CREATE, project)
        self._ensure_assignable(project, data.assignee_id)

        task = Task(
            project_id=project.id,
            created_by_id=self.user.id,
            **data.model_dump(),
        )
        task.project = project
        self._apply_status_invariants(task, previous=None)
        task = self.tasks.add(task)
        record_activity(
            self.db,
            project_id=project.id,
            task_id=task.id,
            actor=self.user,
            verb="task.created",
            payload={"title": task.title},
        )
        self.db.commit()
        return self.to_read(task)

    def update(self, task_id: int, data: TaskUpdate) -> TaskRead:
        task = self.get(task_id)
        # Who may update is decided on the task as it is now, before any changes.
        authorize(self.user, Action.TASK_UPDATE, task)

        changes = data.model_dump(exclude_unset=True)
        if "assignee_id" in changes:
            self._ensure_assignable(task.project, changes["assignee_id"])

        previous_status = task.status
        diff: dict[str, dict[str, Any]] = {}
        for field, value in changes.items():
            old = getattr(task, field)
            if old != value:
                diff[field] = {"from": _jsonable(old), "to": _jsonable(value)}
                setattr(task, field, value)

        # Completion rules are checked against the task as it will be saved.
        self._apply_status_invariants(task, previous=previous_status)

        if diff:
            verb = "task.status_changed" if set(diff) == {"status"} else "task.updated"
            record_activity(
                self.db,
                project_id=task.project_id,
                task_id=task.id,
                actor=self.user,
                verb=verb,
                payload={"title": task.title, "changes": diff},
            )
        self.db.commit()
        self.db.refresh(task)
        return self.to_read(task)

    def delete(self, task_id: int) -> None:
        task = self.get(task_id)
        authorize(self.user, Action.TASK_DELETE, task)
        record_activity(
            self.db,
            project_id=task.project_id,
            task_id=task.id,
            actor=self.user,
            verb="task.deleted",
            payload={"title": task.title},
        )
        self.tasks.delete(task)
        self.db.commit()

    # --- Rules -----------------------------------------------------------------------

    def _ensure_assignable(self, project: Project, assignee_id: int | None) -> None:
        """Data integrity, not permission: tasks can only be assigned to project members."""
        if assignee_id is not None and assignee_id not in project.member_ids:
            raise BusinessRuleError(
                "Tasks can only be assigned to project members",
                code="ASSIGNEE_NOT_MEMBER",
                details={"assignee_id": assignee_id},
            )

    def _apply_status_invariants(self, task: Task, previous: TaskStatus | None) -> None:
        if task.status == TaskStatus.COMPLETED:
            # Holds for every save of a completed task, so required fields can't be
            # cleared after completion either.
            authorize(self.user, Action.TASK_COMPLETE, task)
            if previous != TaskStatus.COMPLETED:
                task.completed_at = datetime.now(UTC)
        else:
            task.completed_at = None

    # --- Mapping ---------------------------------------------------------------------

    def to_read(self, task: Task) -> TaskRead:
        engine = get_policy_engine()
        can_update = engine.evaluate(self.user, Action.TASK_UPDATE, task).allowed
        return TaskRead(
            id=task.id,
            project_id=task.project_id,
            project_name=task.project.name,
            title=task.title,
            description=task.description,
            status=task.status,
            priority=task.priority,
            due_date=task.due_date,
            is_overdue=bool(
                task.due_date
                and task.due_date < date.today()
                and task.status != TaskStatus.COMPLETED
            ),
            assignee=UserBrief.model_validate(task.assignee) if task.assignee else None,
            created_by=UserBrief.model_validate(task.created_by),
            completed_at=task.completed_at,
            created_at=task.created_at,
            updated_at=task.updated_at,
            permissions=TaskPermissions(
                can_update=can_update,
                can_delete=engine.evaluate(self.user, Action.TASK_DELETE, task).allowed,
                can_complete=can_update
                and engine.evaluate(self.user, Action.TASK_COMPLETE, task).allowed,
            ),
        )


def _jsonable(value: Any) -> Any:
    if isinstance(value, date | datetime):
        return value.isoformat()
    return value.value if hasattr(value, "value") else value
