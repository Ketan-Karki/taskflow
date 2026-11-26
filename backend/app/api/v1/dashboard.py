from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import User
from app.schemas.common import Envelope
from app.schemas.dashboard import DashboardStats
from app.services.dashboard import DashboardService

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=Envelope[DashboardStats])
def stats(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Counts across every project the current user is a member of."""
    return Envelope(data=DashboardService(db, user).stats())
