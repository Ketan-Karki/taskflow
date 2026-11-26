"""Shared fixtures.

API tests run against a real PostgreSQL database (TEST_DATABASE_URL) migrated with
Alembic, so constraints, enums and query scoping are exercised exactly as in
production. Tables are truncated between tests.
"""

import os
from collections.abc import Iterator
from pathlib import Path

os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://taskflow:taskflow@localhost:5432/taskflow_test"
)
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("JWT_SECRET", "test-secret-key-for-pytest-only-0123456789")
os.environ.setdefault("LOG_LEVEL", "WARNING")

import pytest  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from alembic import command  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import engine  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="session", autouse=True)
def migrated_database() -> Iterator[None]:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.attributes["configure_logger"] = False
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    yield


@pytest.fixture(autouse=True)
def clean_tables(request: pytest.FixtureRequest) -> Iterator[None]:
    yield
    if "unit" in request.node.nodeid.split("/"):
        return
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
def client() -> Iterator[TestClient]:
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


class ApiUser:
    """A registered user plus an authenticated client helper."""

    def __init__(self, client: TestClient, email: str, name: str) -> None:
        response = client.post(
            "/api/v1/auth/register",
            json={"email": email, "full_name": name, "password": "password123"},
        )
        assert response.status_code == 201, response.text
        body = response.json()["data"]
        self.id: int = body["user"]["id"]
        self.email = email
        self.token: str = body["access_token"]
        self.client = client

    @property
    def headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}

    def get(self, url: str, **kw):
        return self.client.get(url, headers=self.headers, **kw)

    def post(self, url: str, **kw):
        return self.client.post(url, headers=self.headers, **kw)

    def patch(self, url: str, **kw):
        return self.client.patch(url, headers=self.headers, **kw)

    def delete(self, url: str, **kw):
        return self.client.delete(url, headers=self.headers, **kw)


@pytest.fixture
def make_user(client: TestClient):
    counter = {"n": 0}

    def _make(name: str | None = None) -> ApiUser:
        counter["n"] += 1
        label = name or f"user{counter['n']}"
        return ApiUser(client, f"{label.lower()}@example.com", label.title())

    return _make
