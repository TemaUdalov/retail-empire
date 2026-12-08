import os
from pathlib import Path

import pytest
from sqlalchemy.engine import make_url


@pytest.fixture(scope="session")
def isolated_db():
    """Import the application only after selecting the dedicated PostgreSQL database."""
    raw = os.getenv("TEST_DATABASE_URL", "")
    if not raw:
        pytest.skip("Set TEST_DATABASE_URL to a separate PostgreSQL database named retail_test")
    url = make_url(raw)
    if url.drivername != "postgresql+psycopg" or url.database != "retail_test":
        pytest.fail("Integration tests require postgresql+psycopg and database retail_test")
    live = make_url(os.environ.get("DATABASE_URL", "postgresql+psycopg://localhost/retail"))
    if live.database == url.database and live.host == url.host and live.port == url.port:
        pytest.fail("DATABASE_URL and TEST_DATABASE_URL must address different databases")
    os.environ["DATABASE_URL"] = raw
    from alembic import command
    from alembic.config import Config
    from app.db import engine

    assert engine.url == url
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    command.upgrade(cfg, "head")
    yield
    engine.dispose()


@pytest.fixture
def api(isolated_db):
    from app.main import app
    from fastapi.testclient import TestClient

    with TestClient(app) as client:
        assert client.post("/api/game/reset", json={"confirm": True}).status_code == 200
        yield client


@pytest.fixture
def store(api):
    sid = api.get("/api/game").json()["store"]["id"]
    return f"/api/stores/{sid}"
