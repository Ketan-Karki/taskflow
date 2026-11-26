from sqlalchemy.orm import Session

from app.models import User
from app.repositories.tasks import TaskRepository
from app.schemas.dashboard import DashboardStats


class DashboardService:
    def __init__(self, db: Session, user: User) -> None:
        self.tasks = TaskRepository(db)
        self.user = user

    def stats(self) -> DashboardStats:
        return DashboardStats(**self.tasks.dashboard_counts(self.user))
