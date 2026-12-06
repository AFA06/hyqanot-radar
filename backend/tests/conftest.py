import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

FIXTURES = Path(__file__).parent / "fixtures" / "frontend_mock"


def fixture(name: str):
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


@pytest.fixture()
def db_path(tmp_path, monkeypatch):
    path = tmp_path / "avia_radar.db"
    monkeypatch.setenv("AVIA_DB_PATH", str(path))
    # Tests never call the real LLM; LLM behaviour is tested with a stub.
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("ANTHROPIC_AUTH_TOKEN", raising=False)
    monkeypatch.delenv("TRAVELPAYOUTS_TOKEN", raising=False)
    for var in ("GROQ_API_KEY", "AVIA_LLM_PROVIDER", "AVIA_LLM_MODEL", "AVIA_LLM_ENABLED"):
        monkeypatch.delenv(var, raising=False)
    from app.services import live_fares

    live_fares.clear_cache()
    return path


@pytest.fixture()
def client(db_path):
    from main import app

    with TestClient(app) as c:  # runs startup: creates the database
        yield c
