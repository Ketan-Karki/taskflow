from datetime import date

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.authz import Action, scope
from app.models import Project, ProjectStatus, Task, TaskStatus, User
from app.repositories.projects import escape_like
from app.schemas.common import PageParams
from app.schemas.task import TaskFilters, TaskSort

_SORTS = {
    TaskSort.CREATED_DESC: (Task.created_at.desc(),),
    TaskSort.CREATED_ASC: (Task.created_at.asc(),),
    TaskSort.DUE_ASC: (Task.due_date.asc().nulls_last(),),
    TaskSort.DUE_DESC: (Task.due_date.desc().nulls_last(),),
    TaskSort.PRIORITY_DESC: (Task.priority.desc(), Task.due_date.asc().nulls_last()),
    TaskSort.PRIORITY_ASC: (Task.priority.asc(), Task.due_date.asc().nulls_last()),
    TaskSort.UPDATED_DESC: (Task.updated_at.desc(),),
}


class TaskRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get(self, task_id: int) -> Task | None:
        return self.db.get(Task, task_id)

    def add(self, task: Task) -> Task:
        self.db.add(task)
        self.db.flush()
        self.db.refresh(task)
        return task

    def delete(self, task: Task) -> None:
        self.db.delete(task)

    def list_visible(
        self, user: User, filters: TaskFilters, page: PageParams
    ) -> tuple[list[Task], int]:
        conditions = [scope(user, Action.TASK_VIEW, Task)]
        if filters.project_id is not None:
            conditions.append(Task.project_id == filters.project_id)
        if filters.status:
            conditions.append(Task.status.in_(filters.status))
        if filters.priority:
            conditions.append(Task.priority.in_(filters.priority))
        if filters.unassigned:
            conditions.append(Task.assignee_id.is_(None))
        elif filters.assignee_id is not None:
            conditions.append(Task.assignee_id == filters.assignee_id)
        if filters.overdue:
            conditions.append(Task.due_date < date.today())
            conditions.append(Task.status != TaskStatus.COMPLETED)
        if filters.search and filters.search.strip():
            pattern = f"%{escape_like(filters.search.strip())}%"
            conditions.append(
                or_(
                    Task.title.ilike(pattern, escape="\\"),
                    Task.description.ilike(pattern, escape="\\"),
                )
            )

        total = self.db.scalar(select(func.count()).select_from(Task).where(*conditions))
        rows = self.db.scalars(
            select(Task)
            .where(*conditions)
            .order_by(*_SORTS[filters.sort], Task.id.desc())
            .offset(page.offset)
            .limit(page.size)
        ).all()
        return list(rows), total or 0

    def unassign_user_in_project(self, project_id: int, user_id: int) -> int:
        result = self.db.execute(
            update(Task)
            .where(Task.project_id == project_id, Task.assignee_id == user_id)
            .values(assignee_id=None)
        )
        return result.rowcount or 0

    def dashboard_counts(self, user: User) -> dict[str, int]:
        """All dashboard numbers in two aggregate queries over what the user may see."""
        project_row = self.db.execute(
            select(
                func.count(),
                func.count().filter(Project.status == ProjectStatus.ACTIVE),
            ).where(scope(user, Action.PROJECT_VIEW, Project))
        ).one()
        today = date.today()
        open_ = Task.status != TaskStatus.COMPLETED
        task_row = self.db.execute(
            select(
                func.count(),
                func.count().filter(Task.status == TaskStatus.COMPLETED),
                func.count().filter(Task.status == TaskStatus.TODO),
                func.count().filter(Task.status == TaskStatus.IN_PROGRESS),
                func.count().filter(open_, Task.due_date < today),
                func.count().filter(open_, Task.assignee_id == user.id),
            ).where(scope(user, Action.TASK_VIEW, Task))
        ).one()
        total, completed, todo, in_progress, overdue, mine = task_row
        return {
            "total_projects": project_row[0],
            "active_projects": project_row[1],
            "total_tasks": total,
            "completed_tasks": completed,
            "pending_tasks": todo + in_progress,
            "todo_tasks": todo,
            "in_progress_tasks": in_progress,
            "overdue_tasks": overdue,
            "my_open_tasks": mine,
        }
