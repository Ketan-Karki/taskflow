from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import TaskPriority, TaskStatus, User
from app.schemas.common import Envelope, ErrorEnvelope, PageEnvelope, PageParams, page_meta
from app.schemas.task import TaskCreate, TaskFilters, TaskRead, TaskSort, TaskUpdate
from app.services.tasks import TaskService

router = APIRouter(tags=["tasks"])

_errors = {
    401: {"model": ErrorEnvelope},
    403: {"model": ErrorEnvelope},
    404: {"model": ErrorEnvelope},
    422: {"model": ErrorEnvelope},
}


def get_service(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return TaskService(db, user)


def task_filters(
    status_: list[TaskStatus] | None = Query(None, alias="status", description="Repeatable"),
    priority: list[TaskPriority] | None = Query(None, description="Repeatable"),
    assignee_id: int | None = Query(None),
    unassigned: bool = Query(False, description="Only tasks with no assignee"),
    search: str | None = Query(None, max_length=100, description="Matches title or description"),
    overdue: bool = Query(False, description="Open tasks past their due date"),
    sort: TaskSort = Query(TaskSort.CREATED_DESC),
) -> TaskFilters:
    return TaskFilters(
        status=status_,
        priority=priority,
        assignee_id=assignee_id,
        unassigned=unassigned,
        search=search,
        overdue=overdue,
        sort=sort,
    )


@router.get(
    "/projects/{project_id}/tasks", response_model=PageEnvelope[TaskRead], responses=_errors
)
def list_project_tasks(
    project_id: int,
    filters: TaskFilters = Depends(task_filters),
    page: PageParams = Depends(),
    service: TaskService = Depends(get_service),
):
    filters.project_id = project_id
    items, total = service.list_page(filters, page)
    return PageEnvelope(data=items, meta=page_meta(page, total))


@router.post(
    "/projects/{project_id}/tasks",
    status_code=status.HTTP_201_CREATED,
    response_model=Envelope[TaskRead],
    responses=_errors,
)
def create_task(project_id: int, payload: TaskCreate, service: TaskService = Depends(get_service)):
    return Envelope(data=service.create(project_id, payload))


@router.get("/tasks", response_model=PageEnvelope[TaskRead], responses=_errors)
def list_tasks(
    project_id: int | None = Query(None),
    filters: TaskFilters = Depends(task_filters),
    page: PageParams = Depends(),
    service: TaskService = Depends(get_service),
):
    """Tasks across every project the user belongs to (e.g. "assigned to me")."""
    filters.project_id = project_id
    items, total = service.list_page(filters, page)
    return PageEnvelope(data=items, meta=page_meta(page, total))


@router.get("/tasks/{task_id}", response_model=Envelope[TaskRead], responses=_errors)
def get_task(task_id: int, service: TaskService = Depends(get_service)):
    return Envelope(data=service.read(task_id))


@router.patch("/tasks/{task_id}", response_model=Envelope[TaskRead], responses=_errors)
def update_task(task_id: int, payload: TaskUpdate, service: TaskService = Depends(get_service)):
    return Envelope(data=service.update(task_id, payload))


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT, responses=_errors)
def delete_task(task_id: int, service: TaskService = Depends(get_service)):
    service.delete(task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
