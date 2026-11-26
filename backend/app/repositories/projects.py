from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.authz import Action, scope
from app.models import Activity, Project, ProjectMember, ProjectStatus, Task, TaskStatus, User
from app.schemas.common import PageParams
from app.schemas.project import TaskCounts


def escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class ProjectRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get(self, project_id: int) -> Project | None:
        return self.db.get(Project, project_id)

    def add(self, project: Project) -> Project:
        self.db.add(project)
        self.db.flush()
        return project

    def delete(self, project: Project) -> None:
        self.db.delete(project)

    def list_visible(
        self,
        user: User,
        page: PageParams,
        *,
        search: str | None = None,
        status: ProjectStatus | None = None,
    ) -> tuple[list[Project], int]:
        # Visibility comes from the policy engine, not from a hand-written join here.
        conditions = [scope(user, Action.PROJECT_VIEW, Project)]
        if search:
            conditions.append(Project.name.ilike(f"%{escape_like(search)}%", escape="\\"))
        if status:
            conditions.append(Project.status == status)

        total = self.db.scalar(select(func.count()).select_from(Project).where(*conditions))
        rows = self.db.scalars(
            select(Project)
            .where(*conditions)
            .order_by(Project.updated_at.desc(), Project.id.desc())
            .offset(page.offset)
            .limit(page.size)
        ).all()
        return list(rows), total or 0

    def task_counts(self, project_ids: list[int]) -> dict[int, TaskCounts]:
        """Per-project task counts for a page of projects, in one grouped query."""
        if not project_ids:
            return {}
        rows = self.db.execute(
            select(
                Task.project_id,
                func.count(),
                func.count().filter(Task.status == TaskStatus.TODO),
                func.count().filter(Task.status == TaskStatus.IN_PROGRESS),
                func.count().filter(Task.status == TaskStatus.COMPLETED),
            )
            .where(Task.project_id.in_(project_ids))
            .group_by(Task.project_id)
        ).all()
        return {
            pid: TaskCounts(total=t, todo=td, in_progress=ip, completed=c)
            for pid, t, td, ip, c in rows
        }

    # --- Members ---------------------------------------------------------------------

    def members(self, project: Project) -> list[ProjectMember]:
        return list(
            self.db.scalars(
                select(ProjectMember)
                .join(User, User.id == ProjectMember.user_id)
                .where(ProjectMember.project_id == project.id)
                .order_by(
                    case((ProjectMember.user_id == project.owner_id, 0), else_=1),
                    User.full_name,
                )
            ).all()
        )

    def get_member(self, project_id: int, user_id: int) -> ProjectMember | None:
        return self.db.get(ProjectMember, (project_id, user_id))

    # --- Activity --------------------------------------------------------------------

    def activity(self, project_id: int, page: PageParams) -> tuple[list[Activity], int]:
        condition = Activity.project_id == project_id
        total = self.db.scalar(select(func.count()).select_from(Activity).where(condition))
        rows = self.db.scalars(
            select(Activity)
            .where(condition)
            .order_by(Activity.created_at.desc(), Activity.id.desc())
            .offset(page.offset)
            .limit(page.size)
        ).all()
        return list(rows), total or 0
