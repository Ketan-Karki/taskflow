import pytest


@pytest.fixture
def team(make_user):
    """owner owns a project with member; outsider is unrelated."""
    owner, member, outsider = make_user("owner"), make_user("member"), make_user("outsider")
    project = owner.post("/api/v1/projects", json={"name": "Apollo", "description": "Moon"}).json()[
        "data"
    ]
    added = owner.post(f"/api/v1/projects/{project['id']}/members", json={"email": member.email})
    assert added.status_code == 201
    return owner, member, outsider, project


def test_create_project_makes_creator_owner_and_member(make_user):
    owner = make_user("owner")
    response = owner.post("/api/v1/projects", json={"name": "  Apollo  "})

    assert response.status_code == 201
    data = response.json()["data"]
    assert data["name"] == "Apollo"
    assert data["owner"]["id"] == owner.id
    assert data["member_count"] == 1
    assert data["permissions"] == {
        "can_update": True,
        "can_delete": True,
        "can_manage_members": True,
        "can_create_tasks": True,
    }


def test_project_validation(make_user):
    owner = make_user()
    response = owner.post("/api/v1/projects", json={"name": "   "})
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "name"


def test_project_visibility_members_only(team):
    owner, member, outsider, project = team
    url = f"/api/v1/projects/{project['id']}"

    assert owner.get(url).status_code == 200
    assert member.get(url).status_code == 200
    hidden = outsider.get(url)
    assert hidden.status_code == 404
    assert hidden.json()["error"]["code"] == "PROJECT_NOT_FOUND"

    assert [p["id"] for p in member.get("/api/v1/projects").json()["data"]] == [project["id"]]
    assert outsider.get("/api/v1/projects").json()["meta"]["total"] == 0


def test_only_owner_updates_project(team):
    owner, member, outsider, project = team
    url = f"/api/v1/projects/{project['id']}"

    denied = member.patch(url, json={"name": "Hijacked"})
    assert denied.status_code == 403
    assert denied.json()["error"]["details"]["reason"] == "actor_is_project_owner"
    assert outsider.patch(url, json={"name": "Hijacked"}).status_code == 404

    ok = owner.patch(url, json={"name": "Apollo 11", "status": "archived"})
    assert ok.status_code == 200
    assert ok.json()["data"]["name"] == "Apollo 11"
    assert ok.json()["data"]["status"] == "archived"


def test_only_owner_deletes_project(team):
    owner, member, _, project = team
    url = f"/api/v1/projects/{project['id']}"
    owner.post(f"{url}/tasks", json={"title": "A task"})

    assert member.delete(url).status_code == 403
    assert owner.delete(url).status_code == 204
    assert owner.get(url).status_code == 404


def test_member_management(team, make_user):
    owner, member, outsider, project = team
    members_url = f"/api/v1/projects/{project['id']}/members"

    members = owner.get(members_url).json()["data"]
    assert [(m["user"]["id"], m["is_owner"]) for m in members] == [
        (owner.id, True),
        (member.id, False),
    ]

    assert member.post(members_url, json={"email": outsider.email}).status_code == 403
    duplicate = owner.post(members_url, json={"email": member.email})
    assert duplicate.status_code == 409
    unknown = owner.post(members_url, json={"email": "ghost@example.com"})
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "USER_NOT_FOUND"

    owner_removal = owner.delete(f"{members_url}/{owner.id}")
    assert owner_removal.status_code == 422
    assert owner_removal.json()["error"]["code"] == "OWNER_REMOVAL"


def test_removing_member_revokes_access_and_unassigns_tasks(team):
    owner, member, _, project = team
    pid = project["id"]
    task = owner.post(
        f"/api/v1/projects/{pid}/tasks", json={"title": "Fix", "assignee_id": member.id}
    ).json()["data"]

    assert owner.delete(f"/api/v1/projects/{pid}/members/{member.id}").status_code == 204

    assert member.get(f"/api/v1/projects/{pid}").status_code == 404
    assert member.get(f"/api/v1/tasks/{task['id']}").status_code == 404
    assert owner.get(f"/api/v1/tasks/{task['id']}").json()["data"]["assignee"] is None


def test_project_list_pagination_and_search(make_user):
    owner = make_user()
    for i in range(7):
        owner.post("/api/v1/projects", json={"name": f"Project {i}"})
    owner.post("/api/v1/projects", json={"name": "Special 100%"})

    page = owner.get("/api/v1/projects", params={"page": 2, "size": 3}).json()
    assert page["meta"] == {"page": 2, "size": 3, "total": 8, "pages": 3}
    assert len(page["data"]) == 3

    # LIKE wildcards in the search term are treated literally.
    found = owner.get("/api/v1/projects", params={"search": "100%"}).json()
    assert [p["name"] for p in found["data"]] == ["Special 100%"]
    assert owner.get("/api/v1/projects", params={"search": "%"}).json()["meta"]["total"] == 1

    assert owner.get("/api/v1/projects", params={"size": 500}).status_code == 422


def test_activity_timeline(team):
    owner, member, outsider, project = team
    url = f"/api/v1/projects/{project['id']}/activity"
    verbs = [a["verb"] for a in member.get(url).json()["data"]]
    assert verbs == ["member.added", "project.created"]
    assert outsider.get(url).status_code == 404
