from sqlalchemy.orm import Session

from app.authz import Action, authorize, get_policy_engine
from app.core.exceptions import BusinessRuleError, ConflictError, NotFoundError
from app.models import Activity, Project, ProjectMember, ProjectStatus, User
from app.repositories.projects import ProjectRepository
from app.repositories.tasks import TaskRepository
from app.repositories.users import UserRepository
from app.schemas.common import PageParams
from app.schemas.project import (
    MemberRead,
    ProjectCreate,
    ProjectPermissions,
    ProjectRead,
    ProjectUpdate,
    TaskCounts,
)
from app.schemas.user import UserBrief
from app.services.activity import record_activity


class ProjectService:
    def __init__(self, db: Session, user: User) -> None:
        self.db = db
        self.user = user
        self.projects = ProjectRepository(db)

    # --- Queries ---------------------------------------------------------------------

    def get(self, project_id: int) -> Project:
        """Load a project the user can see. Non-members get the same 404 as a missing id."""
        project = self.projects.get(project_id)
        if project is None:
            raise NotFoundError("Project not found", code="PROJECT_NOT_FOUND")
        authorize(self.user, Action.PROJECT_VIEW, project)
        return project

    def list_page(
        self, page: PageParams, search: str | None, status: ProjectStatus | None
    ) -> tuple[list[ProjectRead], int]:
        projects, total = self.projects.list_visible(self.user, page, search=search, status=status)
        counts = self.projects.task_counts([p.id for p in projects])
        return [self.to_read(p, counts.get(p.id)) for p in projects], total

    def read(self, project_id: int) -> ProjectRead:
        project = self.get(project_id)
        return self.to_read(project, self.projects.task_counts([project.id]).get(project.id))

    def members(self, project_id: int) -> list[MemberRead]:
        project = self.get(project_id)
        return [
            MemberRead(
                user=UserBrief.model_validate(m.user),
                is_owner=m.user_id == project.owner_id,
                joined_at=m.joined_at,
            )
            for m in self.projects.members(project)
        ]

    def activity(self, project_id: int, page: PageParams) -> tuple[list[Activity], int]:
        project = self.get(project_id)
        return self.projects.activity(project.id, page)

    # --- Commands --------------------------------------------------------------------

    def create(self, data: ProjectCreate) -> ProjectRead:
        authorize(self.user, Action.PROJECT_CREATE)
        project = Project(name=data.name, description=data.description, owner_id=self.user.id)
        project.memberships = [ProjectMember(user_id=self.user.id, added_by_id=self.user.id)]
        self.projects.add(project)
        record_activity(
            self.db,
            project_id=project.id,
            actor=self.user,
            verb="project.created",
            payload={"name": project.name},
        )
        self.db.commit()
        return self.to_read(project, TaskCounts())

    def update(self, project_id: int, data: ProjectUpdate) -> ProjectRead:
        project = self.get(project_id)
        authorize(self.user, Action.PROJECT_UPDATE, project)
        changes = data.model_dump(exclude_unset=True)
        for field, value in changes.items():
            setattr(project, field, value)
        if changes:
            record_activity(
                self.db,
                project_id=project.id,
                actor=self.user,
                verb="project.updated",
                payload={"fields": sorted(changes)},
            )
        self.db.commit()
        self.db.refresh(project)
        return self.read(project.id)

    def delete(self, project_id: int) -> None:
        project = self.get(project_id)
        authorize(self.user, Action.PROJECT_DELETE, project)
        self.projects.delete(project)
        self.db.commit()

    def add_member(self, project_id: int, email: str) -> MemberRead:
        project = self.get(project_id)
        authorize(self.user, Action.PROJECT_MANAGE_MEMBERS, project)
        new_user = UserRepository(self.db).get_by_email(email)
        if new_user is None:
            raise NotFoundError("No user is registered with that email", code="USER_NOT_FOUND")
        if new_user.id in project.member_ids:
            raise ConflictError("User is already a member", code="ALREADY_MEMBER")
        membership = ProjectMember(user_id=new_user.id, added_by_id=self.user.id)
        project.memberships.append(membership)
        record_activity(
            self.db,
            project_id=project.id,
            actor=self.user,
            verb="member.added",
            payload={"user_id": new_user.id, "name": new_user.full_name},
        )
        self.db.commit()
        self.db.refresh(membership)
        return MemberRead(
            user=UserBrief.model_validate(new_user), is_owner=False, joined_at=membership.joined_at
        )

    def remove_member(self, project_id: int, user_id: int) -> None:
        project = self.get(project_id)
        authorize(self.user, Action.PROJECT_MANAGE_MEMBERS, project)
        if user_id == project.owner_id:
            raise BusinessRuleError("The project owner cannot be removed", code="OWNER_REMOVAL")
        membership = self.projects.get_member(project.id, user_id)
        if membership is None:
            raise NotFoundError("User is not a member of this project", code="MEMBER_NOT_FOUND")
        project.memberships.remove(membership)
        # A removed member can no longer see the project, so their tasks go back to the pool.
        unassigned = TaskRepository(self.db).unassign_user_in_project(project.id, user_id)
        record_activity(
            self.db,
            project_id=project.id,
            actor=self.user,
            verb="member.removed",
            payload={"user_id": user_id, "tasks_unassigned": unassigned},
        )
        self.db.commit()

    # --- Mapping ---------------------------------------------------------------------

    def to_read(self, project: Project, counts: TaskCounts | None) -> ProjectRead:
        engine = get_policy_engine()

        def can(action: Action) -> bool:
            return engine.evaluate(self.user, action, project).allowed

        return ProjectRead(
            id=project.id,
            name=project.name,
            description=project.description,
            status=project.status,
            owner=UserBrief.model_validate(project.owner),
            member_count=len(project.memberships),
            task_counts=counts or TaskCounts(),
            permissions=ProjectPermissions(
                can_update=can(Action.PROJECT_UPDATE),
                can_delete=can(Action.PROJECT_DELETE),
                can_manage_members=can(Action.PROJECT_MANAGE_MEMBERS),
                can_create_tasks=can(Action.TASK_CREATE),
            ),
            created_at=project.created_at,
            updated_at=project.updated_at,
        )
