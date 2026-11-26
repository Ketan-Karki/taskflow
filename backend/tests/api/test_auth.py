from datetime import UTC, datetime, timedelta

import jwt

COOKIE = "taskflow_refresh"


def use_refresh_cookie(client, value):
    client.cookies.clear()
    client.cookies.set(COOKIE, value, domain="testserver.local", path="/api/v1/auth")


def register(client, email="alice@example.com", password="password123"):
    return client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Alice", "password": password},
    )


def test_register_returns_tokens_and_sets_refresh_cookie(client):
    response = register(client)

    assert response.status_code == 201
    body = response.json()["data"]
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "alice@example.com"
    assert "password_hash" not in body["user"]
    cookie = response.headers["set-cookie"]
    assert COOKIE in cookie and "HttpOnly" in cookie and "Path=/api/v1/auth" in cookie


def test_register_normalises_email_and_rejects_duplicates(client):
    assert register(client, email="Alice@Example.com").status_code == 201
    response = register(client, email="alice@example.com")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "EMAIL_TAKEN"


def test_register_validates_input(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "not-an-email", "full_name": "  ", "password": "short"},
    )
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert {d["field"] for d in error["details"]} == {"email", "full_name", "password"}


def test_password_is_hashed_with_argon2(client):
    from sqlalchemy import select

    from app.db.session import SessionLocal
    from app.models import User

    register(client)
    with SessionLocal() as db:
        stored = db.scalar(select(User.password_hash))
    assert stored.startswith("$argon2id$")


def test_login_success_and_failure(client):
    register(client)
    ok = client.post(
        "/api/v1/auth/login", json={"email": "alice@example.com", "password": "password123"}
    )
    assert ok.status_code == 200

    bad = client.post(
        "/api/v1/auth/login", json={"email": "alice@example.com", "password": "wrong-pass1"}
    )
    unknown = client.post(
        "/api/v1/auth/login", json={"email": "nobody@example.com", "password": "password123"}
    )
    # Same response for wrong password and unknown email: no account enumeration.
    assert bad.status_code == unknown.status_code == 401
    assert bad.json() == unknown.json()


def test_protected_route_requires_valid_token(client):
    token = register(client).json()["data"]["access_token"]

    assert client.get("/api/v1/auth/me").status_code == 401
    garbage = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer nope"})
    assert garbage.json()["error"]["code"] == "TOKEN_INVALID"
    ok = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert ok.status_code == 200
    assert ok.json()["data"]["email"] == "alice@example.com"


def test_expired_and_forged_tokens_are_rejected(client):
    user_id = register(client).json()["data"]["user"]["id"]
    past = datetime.now(UTC) - timedelta(minutes=5)
    expired = jwt.encode(
        {"sub": str(user_id), "type": "access", "exp": past},
        "test-secret-key-for-pytest-only-0123456789",
        algorithm="HS256",
    )
    forged = jwt.encode(
        {"sub": str(user_id), "type": "access", "exp": datetime.now(UTC) + timedelta(hours=1)},
        "some-other-secret-key-entirely-0123456789",
        algorithm="HS256",
    )
    r1 = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"})
    r2 = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {forged}"})
    assert r1.json()["error"]["code"] == "TOKEN_EXPIRED"
    assert r2.json()["error"]["code"] == "TOKEN_INVALID"


def test_refresh_rotates_token_and_detects_reuse(client):
    register(client)
    first = client.cookies.get(COOKIE)

    refreshed = client.post("/api/v1/auth/refresh")
    assert refreshed.status_code == 200
    second = client.cookies.get(COOKIE)
    assert second and second != first

    # Replaying the old token revokes the whole family, including the new one.
    use_refresh_cookie(client, first)
    replay = client.post("/api/v1/auth/refresh")
    assert replay.status_code == 401
    assert replay.json()["error"]["code"] == "REFRESH_TOKEN_REUSED"

    use_refresh_cookie(client, second)
    assert client.post("/api/v1/auth/refresh").status_code == 401


def test_logout_revokes_refresh_token(client):
    register(client)
    token = client.cookies.get(COOKIE)

    assert client.post("/api/v1/auth/logout").status_code == 204
    use_refresh_cookie(client, token)
    assert client.post("/api/v1/auth/refresh").status_code == 401


def test_refresh_without_cookie(client):
    response = client.post("/api/v1/auth/refresh")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "REFRESH_TOKEN_MISSING"
