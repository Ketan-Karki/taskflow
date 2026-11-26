from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import ProjectStatus, User
from app.schemas.common import Envelope, ErrorEnvelope, PageEnvelope, PageParams, page_meta
from app.schemas.project import (
    ActivityRead,
    MemberAdd,
    MemberRead,
    ProjectCreate,
    ProjectRead,
    ProjectUpdate,
)
from app.services.projects import ProjectService

router = APIRouter(prefix="/projects", tags=["projects"])

_errors = {
    401: {"model": ErrorEnvelope},
    403: {"model": ErrorEnvelope},
    404: {"model": ErrorEnvelope},
    422: {"model": ErrorEnvelope},
}


def get_service(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> ProjectService:
    return ProjectService(db, user)


@router.get("", response_model=PageEnvelope[ProjectRead], responses=_errors)
def list_projects(
    page: PageParams = Depends(),
    search: str | None = Query(None, max_length=100, description="Match on project name"),
    status_filter: ProjectStatus | None = Query(None, alias="status"),
    service: ProjectService = Depends(get_service),
):
    """Projects the current user is a member of."""
    items, total = service.list_page(page, search, status_filter)
    return PageEnvelope(data=items, meta=page_meta(page, total))


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=Envelope[ProjectRead],
    responses=_errors,
)
def create_project(payload: ProjectCreate, service: ProjectService = Depends(get_service)):
    return Envelope(data=service.create(payload))


@router.get("/{project_id}", response_model=Envelope[ProjectRead], responses=_errors)
def get_project(project_id: int, service: ProjectService = Depends(get_service)):
    return Envelope(data=service.read(project_id))


@router.patch("/{project_id}", response_model=Envelope[ProjectRead], responses=_errors)
def update_project(
    project_id: int, payload: ProjectUpdate, service: ProjectService = Depends(get_service)
):
    return Envelope(data=service.update(project_id, payload))


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT, responses=_errors)
def delete_project(project_id: int, service: ProjectService = Depends(get_service)):
    service.delete(project_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{project_id}/members", response_model=Envelope[list[MemberRead]], responses=_errors)
def list_members(project_id: int, service: ProjectService = Depends(get_service)):
    return Envelope(data=service.members(project_id))


@router.post(
    "/{project_id}/members",
    status_code=status.HTTP_201_CREATED,
    response_model=Envelope[MemberRead],
    responses={409: {"model": ErrorEnvelope}, **_errors},
)
def add_member(project_id: int, payload: MemberAdd, service: ProjectService = Depends(get_service)):
    """Add a registered user to the project by email. Owner only."""
    return Envelope(data=service.add_member(project_id, payload.email))


@router.delete(
    "/{project_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT, responses=_errors
)
def remove_member(project_id: int, user_id: int, service: ProjectService = Depends(get_service)):
    """Remove a member. Their tasks in this project become unassigned. Owner only."""
    service.remove_member(project_id, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{project_id}/activity", response_model=PageEnvelope[ActivityRead], responses=_errors)
def project_activity(
    project_id: int, page: PageParams = Depends(), service: ProjectService = Depends(get_service)
):
    items, total = service.activity(project_id, page)
    return PageEnvelope(
        data=[ActivityRead.model_validate(a) for a in items], meta=page_meta(page, total)
    )
