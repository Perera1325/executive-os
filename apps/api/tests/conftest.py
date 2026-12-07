import os
import shutil
import tempfile

TEST_DB = os.environ.get("EOS_TEST_DATABASE_URL", "postgresql+psycopg://eos:eos_dev_only@localhost:5432/eos_test")
os.environ.update({"EOS_DATABASE_URL": TEST_DB, "EOS_ENV": "test", "EOS_UPLOAD_DIR": tempfile.mkdtemp(prefix="eos-up-"),
                   "EOS_NEWS_FEEDS": "", "EOS_LIVE_RATES": "false"})

import pyotp  # noqa: E402
import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.security import limiter  # noqa: E402

PW = "Correct-Horse-42"


@pytest.fixture(scope="session", autouse=True)
def _migrate():
    """Build the schema through the real Alembic migration, so migrations are tested too."""
    with engine.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
    command.upgrade(Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini")), "head")
    yield
    shutil.rmtree(os.environ["EOS_UPLOAD_DIR"], ignore_errors=True)


@pytest.fixture(autouse=True)
def _clean():
    limiter.reset()
    with engine.begin() as c:
        c.execute(text("TRUNCATE " + ",".join(f'"{t.name}"' for t in Base.metadata.sorted_tables) + " CASCADE"))
    yield


def new_client() -> TestClient:
    return TestClient(app, headers={"X-Requested-With": "eos"})


def register(email="owner@example.com", org="Test Org", pw=PW) -> TestClient:
    c = new_client()
    r = c.post("/api/v1/auth/register", json={"email": email, "password": pw, "full_name": "Test Owner", "org_name": org})
    assert r.status_code == 201, r.text
    return c


def add_user(owner: TestClient, email: str, role: str, pw=PW) -> TestClient:
    r = owner.post("/api/v1/users", json={"email": email, "full_name": role.title(), "role": role, "temporary_password": pw})
    assert r.status_code == 201, r.text
    c = new_client()
    assert c.post("/api/v1/auth/login", json={"email": email, "password": pw}).status_code == 200
    r = c.post("/api/v1/auth/change-password", json={"current_password": pw, "new_password": pw + "x"})
    assert r.status_code == 204, r.text
    return c


@pytest.fixture
def owner():
    return register()


@pytest.fixture
def totp():
    return pyotp.TOTP
