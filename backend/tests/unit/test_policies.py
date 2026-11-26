"""Table-driven tests for every policy in policies.yaml, using in-memory objects (no DB)."""

from datetime import date

import pytest

from app.authz import Action, AuthorizationError, PolicyConfigError, PolicyEngine
from app.core.config import get_settings
from app.models import Project, ProjectMember, Task, TaskPriority, TaskStatus, User

OWNER, MEMBER, OTHER_MEMBER, OUTSIDER = 1, 2, 3, 4


@pytest.fixture(scope="module")
def engine() -> PolicyEngine:
    return PolicyEngine.from_file(get_settings().policy_file)


def user(uid: int) -> User:
    return User(id=uid, email=f"u{uid}@example.com", full_name=f"U{uid}")


def project() -> Project:
    p = Project(id=10, name="Apollo", owner_id=OWNER)
    p.memberships = [ProjectMember(user_id=uid) for uid in (OWNER, MEMBER, OTHER_MEMBER)]
    return p


def task(**overrides) -> Task:
    fields = dict(
        id=100,
        title="Write spec",
        description="Draft the API spec",
        status=TaskStatus.TODO,
        priority=TaskPriority.MEDIUM,
        due_date=date(2030, 1, 1),
        created_by_id=MEMBER,
        assignee_id=OTHER_MEMBER,
    )
    fields.update(overrides)
    t = Task(**fields)
    t.project = project()
    return t


@pytest.mark.parametrize(
    ("actor", "expected"),
    [(OWNER, True), (MEMBER, True), (OUTSIDER, False)],
)
def test_project_view_requires_membership(engine, actor, expected):
    assert engine.evaluate(user(actor), Action.PROJECT_VIEW, project()).allowed is expected


@pytest.mark.parametrize(
    "action", [Action.PROJECT_UPDATE, Action.PROJECT_DELETE, Action.PROJECT_MANAGE_MEMBERS]
)
@pytest.mark.parametrize(("actor", "expected"), [(OWNER, True), (MEMBER, False), (OUTSIDER, False)])
def test_owner_only_project_actions(engine, action, actor, expected):
    assert engine.evaluate(user(actor), action, project()).allowed is expected


@pytest.mark.parametrize(("actor", "expected"), [(OWNER, True), (MEMBER, True), (OUTSIDER, False)])
def test_task_create_requires_membership(engine, actor, expected):
    assert engine.evaluate(user(actor), Action.TASK_CREATE, project()).allowed is expected


@pytest.mark.parametrize(
    ("actor", "task_kwargs", "expected"),
    [
        (MEMBER, {}, True),  # creator
        (OTHER_MEMBER, {}, True),  # assignee
        (OWNER, {}, False),  # owner, but neither creator nor assignee
        (MEMBER, {"assignee_id": None}, True),
        (OTHER_MEMBER, {"assignee_id": None}, False),
        (OUTSIDER, {"created_by_id": OUTSIDER}, False),  # creator who left the project
    ],
)
def test_task_update_creator_or_assignee(engine, actor, task_kwargs, expected):
    decision = engine.evaluate(user(actor), Action.TASK_UPDATE, task(**task_kwargs))
    assert decision.allowed is expected


@pytest.mark.parametrize(
    ("actor", "status", "expected", "reason"),
    [
        (OWNER, TaskStatus.TODO, True, None),
        (OWNER, TaskStatus.IN_PROGRESS, False, "task_status_is_todo"),
        (OWNER, TaskStatus.COMPLETED, False, "task_status_is_todo"),
        (MEMBER, TaskStatus.TODO, False, "actor_is_project_owner"),  # creator, not owner
    ],
)
def test_task_delete_owner_and_todo_only(engine, actor, status, expected, reason):
    completed_at = None if status != TaskStatus.COMPLETED else date(2030, 1, 1)
    decision = engine.evaluate(
        user(actor), Action.TASK_DELETE, task(status=status, completed_at=completed_at)
    )
    assert decision.allowed is expected
    assert (decision.failed.name if decision.failed else None) == reason


@pytest.mark.parametrize(
    ("task_kwargs", "expected", "reason"),
    [
        ({}, True, None),
        ({"assignee_id": None}, False, "task_has_assignee"),
        ({"description": None}, False, "task_required_fields_complete"),
        ({"description": "   "}, False, "task_required_fields_complete"),
        ({"due_date": None}, False, "task_required_fields_complete"),
    ],
)
def test_task_completion_requires_assignee_and_fields(engine, task_kwargs, expected, reason):
    decision = engine.evaluate(user(OTHER_MEMBER), Action.TASK_COMPLETE, task(**task_kwargs))
    assert decision.allowed is expected
    assert (decision.failed.name if decision.failed else None) == reason


def test_denial_maps_to_configured_response(engine):
    with pytest.raises(AuthorizationError) as hidden:
        engine.authorize(user(OUTSIDER), Action.PROJECT_VIEW, project())
    assert hidden.value.status_code == 404
    assert hidden.value.details is None  # no hints about hidden resources

    with pytest.raises(AuthorizationError) as forbidden:
        engine.authorize(user(MEMBER), Action.PROJECT_DELETE, project())
    assert forbidden.value.status_code == 403
    assert forbidden.value.details == {
        "action": "project:delete",
        "reason": "actor_is_project_owner",
    }

    with pytest.raises(AuthorizationError) as unprocessable:
        engine.authorize(user(OTHER_MEMBER), Action.TASK_COMPLETE, task(assignee_id=None))
    assert unprocessable.value.status_code == 422
    assert unprocessable.value.code == "TASK_NOT_COMPLETABLE"


def test_policies_are_configurable_without_code_changes():
    # Same conditions, different rule: let any member delete Todo tasks.
    relaxed = PolicyEngine.from_dict(
        {
            "policies": {
                "task:delete": {"rule": {"all": ["actor_is_project_member", "task_status_is_todo"]}}
            }
        },
        require_all_actions=False,
    )
    assert relaxed.evaluate(user(MEMBER), Action.TASK_DELETE, task()).allowed


def test_unknown_action_is_denied(engine):
    decision = engine.evaluate(user(OWNER), "project:launch_rocket", project())
    assert decision.allowed is False


@pytest.mark.parametrize(
    ("document", "message"),
    [
        ({}, "policies"),
        ({"policies": {"project:fly": {"rule": "authenticated"}}}, "Unknown action"),
        ({"policies": {"project:view": {"rule": "is_admin"}}}, "unknown condition"),
        ({"policies": {"project:view": {"rule": {"xor": ["authenticated"]}}}}, "operator"),
        ({"policies": {"project:view": {"rule": {"all": []}}}}, "non-empty"),
        ({"policies": {"project:view": {}}}, "must define a 'rule'"),
    ],
)
def test_invalid_policy_files_fail_fast(document, message):
    with pytest.raises(PolicyConfigError, match=message):
        PolicyEngine.from_dict(document, require_all_actions=False)


def test_every_action_needs_a_policy():
    with pytest.raises(PolicyConfigError, match="No policy defined"):
        PolicyEngine.from_dict({"policies": {"project:view": {"rule": "authenticated"}}})


def test_list_scopes_compile_to_sql(engine):
    sql = str(engine.scope(user(MEMBER), Action.PROJECT_VIEW, Project))
    assert "project_members" in sql

    with pytest.raises(PolicyConfigError, match="no SQL form"):
        engine.scope(user(MEMBER), Action.TASK_DELETE, Task)
