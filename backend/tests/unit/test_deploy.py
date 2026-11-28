"""Single-service deploy: config normalisation and SPA serving. No database needed."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.errors import register_exception_handlers
from app.core.config import Settings
from app.main import mount_spa


def test_hosted_postgres_urls_use_psycopg3() -> None:
    for url in ("postgres://u:p@h:5432/db", "postgresql://u:p@h:5432/db"):
        assert Settings(database_url=url).database_url == "postgresql+psycopg://u:p@h:5432/db"
    explicit = "postgresql+psycopg://u:p@h/db"
    assert Settings(database_url=explicit).database_url == explicit


def make_client(tmp_path: Path) -> TestClient:
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<html>spa</html>")
    (tmp_path / "assets" / "app.js").write_text("console.log(1)")
    (tmp_path.parent / "secret.txt").write_text("nope")
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/api/ping")
    def ping() -> dict[str, str]:
        return {"ok": "yes"}

    mount_spa(app, tmp_path)
    return TestClient(app)


def test_spa_serves_assets_routes_and_keeps_api_404s(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    asset = client.get("/assets/app.js")
    assert asset.status_code == 200
    assert "immutable" in asset.headers["cache-control"]

    for route in ("/", "/projects/3", "/tasks/9/anything"):
        page = client.get(route)
        assert page.status_code == 200 and "spa" in page.text
        assert page.headers["cache-control"] == "no-cache"

    assert client.get("/api/ping").json() == {"ok": "yes"}
    missing = client.get("/api/nope")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "NOT_FOUND"


def test_spa_does_not_serve_files_outside_its_folder(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    response = client.get("/..%2Fsecret.txt")
    assert "nope" not in response.text
