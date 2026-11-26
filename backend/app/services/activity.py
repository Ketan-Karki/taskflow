from typing import Any

from sqlalchemy.orm import Session

from app.models import Activity, User


def record_activity(
    db: Session,
    *,
    project_id: int,
    actor: User,
    verb: str,
    task_id: int | None = None,
    payload: dict[str, Any] | None = None,
) -> None:
    """Append to the project's timeline. Written in the same transaction as the change."""
    db.add(
        Activity(
            project_id=project_id,
            task_id=task_id,
            actor_id=actor.id,
            verb=verb,
            payload=payload or {},
        )
    )
