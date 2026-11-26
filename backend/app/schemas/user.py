from datetime import datetime

from app.schemas.common import ORMModel


class UserBrief(ORMModel):
    id: int
    email: str
    full_name: str


class UserRead(UserBrief):
    created_at: datetime
