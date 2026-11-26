from datetime import date, timedelta

import pytest

COMPLETE_FIELDS = {"description": "All the details", "due_date": "2030-01-01"}


@pytest.fixture
def board(make_user):
    """owner's project with two members (alice, bob) and an outsider."""
    owner, alice, bob, outsider = (make_user(n) for n in ("owner", "alice", "bob", "outsider"))
    pid = owner.post("/api/v1/projects", json={"name": "Board"}).json()["data"]["id"]
    for u in (alice, bob):
        owner.post(f"/api/v1/projects/{pid}/members", json={"email": u.email})
    return owner, alice, bob, outsider, pid


def create(user, pid, **fields):
    body = {"title": "Task", **fields}
    response = user.post(f"/api/v1/projects/{pid}/tasks", json=body)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def test_only_members_create_tasks(board):
    owner, alice, _, outsider, pid = board
    task = create(alice, pid, title="Write docs", priority="high")
    assert task["created_by"]["id"] == alice.id
    assert task["status"] == "todo"
    assert task["priority"] == "high"

    denied = outsider.post(f"/api/v1/projects/{pid}/tasks", json={"title": "Sneaky"})
    assert denied.status_code == 404  # outsider can't even see the project


def test_assignee_must_be_project_member(board):
    owner, alice, _, outsider, pid = board
    response = alice.post(
        f"/api/v1/projects/{pid}/tasks", json={"title": "X", "assignee_id": outsider.id}
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "ASSIGNEE_NOT_MEMBER"


def test_task_update_by_creator_or_assignee_only(board):
    owner, alice, bob, _, pid = board
    task = create(alice, pid, assignee_id=bob.id)
    url = f"/api/v1/tasks/{task['id']}"

    assert alice.patch(url, json={"title": "By creator"}).status_code == 200
    assert bob.patch(url, json={"title": "By assignee"}).status_code == 200

    # The owner is neither creator nor assignee: the policy says no.
    denied = owner.patch(url, json={"title": "By owner"})
    assert denied.status_code == 403
    assert denied.json()["error"]["details"]["action"] == "task:update"


def test_reassignment_moves_update_rights(board):
    _, alice, bob, _, pid = board
    task = create(alice, pid)
    url = f"/api/v1/tasks/{task['id']}"

    assert bob.patch(url, json={"priority": "low"}).status_code == 403
    alice.patch(url, json={"assignee_id": bob.id})
    assert bob.patch(url, json={"priority": "low"}).status_code == 200


def test_task_delete_requires_owner_and_todo(board):
    owner, alice, _, _, pid = board
    todo = create(alice, pid)
    started = create(alice, pid, status="in_progress")

    denied_member = alice.delete(f"/api/v1/tasks/{todo['id']}")
    assert denied_member.status_code == 403
    assert denied_member.json()["error"]["details"]["reason"] == "actor_is_project_owner"

    denied_status = owner.delete(f"/api/v1/tasks/{started['id']}")
    assert denied_status.status_code == 403
    assert denied_status.json()["error"]["details"]["reason"] == "task_status_is_todo"

    assert owner.delete(f"/api/v1/tasks/{todo['id']}").status_code == 204
    assert owner.get(f"/api/v1/tasks/{todo['id']}").status_code == 404


def test_completion_requires_assignee_and_required_fields(board):
    _, alice, bob, _, pid = board
    task = create(alice, pid)
    url = f"/api/v1/tasks/{task['id']}"

    no_assignee = alice.patch(url, json={"status": "completed", **COMPLETE_FIELDS})
    assert no_assignee.status_code == 422
    assert no_assignee.json()["error"]["code"] == "TASK_NOT_COMPLETABLE"
    assert no_assignee.json()["error"]["details"]["reason"] == "task_has_assignee"

    missing_fields = alice.patch(url, json={"status": "completed", "assignee_id": bob.id})
    assert missing_fields.status_code == 422
    assert missing_fields.json()["error"]["details"]["reason"] == "task_required_fields_complete"

    # The failed update was rolled back as a whole.
    assert alice.get(url).json()["data"]["assignee"] is None

    done = alice.patch(url, json={"status": "completed", "assignee_id": bob.id, **COMPLETE_FIELDS})
    assert done.status_code == 200
    assert done.json()["data"]["completed_at"] is not None

    # Required fields can't be cleared while completed; reopening clears completed_at.
    assert alice.patch(url, json={"description": None}).status_code == 422
    reopened = alice.patch(url, json={"status": "in_progress"}).json()["data"]
    assert reopened["completed_at"] is None


def test_create_task_already_completed_is_checked(board):
    _, alice, bob, _, pid = board
    response = alice.post(
        f"/api/v1/projects/{pid}/tasks", json={"title": "Done", "status": "completed"}
    )
    assert response.status_code == 422
    create(alice, pid, status="completed", assignee_id=bob.id, **COMPLETE_FIELDS)


def test_permissions_in_response_match_policies(board):
    owner, alice, bob, _, pid = board
    task = create(alice, pid, assignee_id=bob.id, **COMPLETE_FIELDS)
    url = f"/api/v1/tasks/{task['id']}"

    assert owner.get(url).json()["data"]["permissions"] == {
        "can_update": False,
        "can_delete": True,
        "can_complete": False,
    }
    assert bob.get(url).json()["data"]["permissions"] == {
        "can_update": True,
        "can_delete": False,
        "can_complete": True,
    }


def test_update_validation(board):
    _, alice, _, _, pid = board
    task = create(alice, pid)
    url = f"/api/v1/tasks/{task['id']}"
    assert alice.patch(url, json={"status": "blocked"}).status_code == 422
    assert alice.patch(url, json={"title": None}).status_code == 422
    assert alice.patch(url, json={"due_date": "tomorrow"}).status_code == 422


def test_search_filter_sort_and_paginate(board):
    owner, alice, bob, _, pid = board
    create(alice, pid, title="Fix login bug", priority="high", assignee_id=bob.id)
    create(alice, pid, title="Write README", description="Mention the login flow")
    create(alice, pid, title="Deploy", priority="low", status="in_progress")
    for i in range(5):
        create(alice, pid, title=f"Chore {i}", priority="medium")
    url = f"/api/v1/projects/{pid}/tasks"

    def titles(**params):
        return [t["title"] for t in owner.get(url, params=params).json()["data"]]

    assert sorted(titles(search="LOGIN")) == ["Fix login bug", "Write README"]
    assert titles(priority="high") == ["Fix login bug"]
    assert sorted(titles(priority=["high", "low"])) == ["Deploy", "Fix login bug"]
    assert titles(status="in_progress") == ["Deploy"]
    assert titles(assignee_id=bob.id) == ["Fix login bug"]
    assert len(titles(unassigned=True)) == 7
    assert titles(sort="-priority")[0] == "Fix login bug"
    assert titles(sort="priority")[0] == "Deploy"

    page = owner.get(url, params={"page": 3, "size": 3}).json()
    assert page["meta"] == {"page": 3, "size": 3, "total": 8, "pages": 3}
    assert len(page["data"]) == 2


def test_cross_project_task_list_is_scoped(board, make_user):
    owner, alice, _, outsider, pid = board
    create(alice, pid, title="Board task")
    other_pid = outsider.post("/api/v1/projects", json={"name": "Secret"}).json()["data"]["id"]
    create(outsider, other_pid, title="Secret task")

    assert [t["title"] for t in alice.get("/api/v1/tasks").json()["data"]] == ["Board task"]
    assert alice.get("/api/v1/tasks", params={"project_id": other_pid}).status_code == 404


def test_dashboard_stats(board):
    owner, alice, bob, _, pid = board
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    create(alice, pid, assignee_id=bob.id, due_date=yesterday)
    create(alice, pid, status="in_progress", assignee_id=bob.id)
    create(alice, pid, status="completed", assignee_id=bob.id, **COMPLETE_FIELDS)
    archived = owner.post("/api/v1/projects", json={"name": "Old"}).json()["data"]["id"]
    owner.patch(f"/api/v1/projects/{archived}", json={"status": "archived"})

    stats = owner.get("/api/v1/dashboard/stats").json()["data"]
    assert stats == {
        "total_projects": 2,
        "active_projects": 1,
        "total_tasks": 3,
        "completed_tasks": 1,
        "pending_tasks": 2,
        "todo_tasks": 1,
        "in_progress_tasks": 1,
        "overdue_tasks": 1,
        "my_open_tasks": 0,
    }
    assert bob.get("/api/v1/dashboard/stats").json()["data"]["my_open_tasks"] == 2
