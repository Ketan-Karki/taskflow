from app.scripts.seed import DEMO_PASSWORD, seed


def test_seed_is_idempotent_and_demonstrates_visibility(client):
    seed()
    seed()  # second run is a no-op

    login = client.post(
        "/api/v1/auth/login", json={"email": "alice@demo.com", "password": DEMO_PASSWORD}
    )
    headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}
    projects = client.get("/api/v1/projects", headers=headers).json()
    # Alice is not a member of Bob's "Mobile app" project.
    assert [p["name"] for p in projects["data"]] == ["Website relaunch"]
