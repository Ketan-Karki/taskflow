"""Load demo data so reviewers can log in and see every policy in action.

    python -m app.scripts.seed

Idempotent: does nothing if the demo users already exist.
"""

import logging
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from app.core.logging import configure_logging
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import Activity, Project, ProjectMember, Task, TaskPriority, TaskStatus, User

DEMO_PASSWORD = "Password123"
logger = logging.getLogger("app.seed")


def seed() -> None:
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.email == "alice@demo.com")):
            logger.info("Demo data already present; skipping")
            return

        password = hash_password(DEMO_PASSWORD)
        alice, bob, carol = (
            User(
                email=f"{name.lower()}@demo.com", full_name=f"{name} {last}", password_hash=password
            )
            for name, last in (("Alice", "Owner"), ("Bob", "Builder"), ("Carol", "Tester"))
        )
        db.add_all([alice, bob, carol])
        db.flush()

        website = Project(
            name="Website relaunch",
            description="New marketing site, owned by Alice. Bob and Carol are members.",
            owner_id=alice.id,
        )
        website.memberships = [
            ProjectMember(user_id=uid, added_by_id=alice.id) for uid in (alice.id, bob.id, carol.id)
        ]
        mobile = Project(
            name="Mobile app",
            description="Bob's project. Alice is not a member, so she cannot see it.",
            owner_id=bob.id,
        )
        mobile.memberships = [
            ProjectMember(user_id=uid, added_by_id=bob.id) for uid in (bob.id, carol.id)
        ]
        db.add_all([website, mobile])
        db.flush()
        for project, owner, others in ((website, alice, (bob, carol)), (mobile, bob, (carol,))):
            db.add(
                Activity(
                    project_id=project.id,
                    actor_id=owner.id,
                    verb="project.created",
                    payload={"name": project.name},
                )
            )
            for other in others:
                db.add(
                    Activity(
                        project_id=project.id,
                        actor_id=owner.id,
                        verb="member.added",
                        payload={"user_id": other.id, "name": other.full_name},
                    )
                )

        today = date.today()
        tasks = [
            (
                website,
                "Design new homepage",
                "Hero, pricing teaser and footer.",
                TaskStatus.IN_PROGRESS,
                TaskPriority.HIGH,
                today + timedelta(days=3),
                bob,
                alice,
            ),
            (
                website,
                "Write launch blog post",
                "Announce the relaunch.",
                TaskStatus.TODO,
                TaskPriority.MEDIUM,
                today + timedelta(days=7),
                carol,
                alice,
            ),
            (website, "Set up analytics", None, TaskStatus.TODO, TaskPriority.LOW, None, None, bob),
            (
                website,
                "Fix broken contact form",
                "Form posts to the old endpoint.",
                TaskStatus.TODO,
                TaskPriority.HIGH,
                today - timedelta(days=2),
                bob,
                carol,
            ),
            (
                website,
                "Choose hosting provider",
                "Compared three providers.",
                TaskStatus.COMPLETED,
                TaskPriority.MEDIUM,
                today - timedelta(days=5),
                alice,
                alice,
            ),
            (
                mobile,
                "Push notifications",
                "Spike on FCM and APNs.",
                TaskStatus.TODO,
                TaskPriority.MEDIUM,
                today + timedelta(days=10),
                carol,
                bob,
            ),
        ]
        for project, title, desc, status, priority, due, assignee, creator in tasks:
            task = Task(
                project_id=project.id,
                title=title,
                description=desc,
                status=status,
                priority=priority,
                due_date=due,
                assignee_id=assignee.id if assignee else None,
                created_by_id=creator.id,
                completed_at=datetime.now(UTC) if status == TaskStatus.COMPLETED else None,
            )
            db.add(task)
            db.flush()
            db.add(
                Activity(
                    project_id=project.id,
                    task_id=task.id,
                    actor_id=creator.id,
                    verb="task.created",
                    payload={"title": title},
                )
            )
        db.commit()
        logger.info("Seeded demo users alice/bob/carol@demo.com (password: %s)", DEMO_PASSWORD)


if __name__ == "__main__":
    configure_logging()
    seed()
