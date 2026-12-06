"""The advisor uses only database facts; LLM output with an unknown number is rejected."""

from conftest import fixture

from app.services import advisor
from app.services.advisor import unsupported_numbers

BRIEF_QUESTION = ("Сигнал #1: объясни, что изменилось на TAS-MOW у SU, какие цифры это подтверждают, "
                  "чего не хватает и что проверить аналитику.")


def test_offline_alert_brief_matches_frontend(client):
    r = client.post("/api/ask", json={"question": BRIEF_QUESTION}).json()
    assert r == fixture("alert_brief_1")


def test_offline_route_answer_matches_frontend(client):
    r = client.post("/api/ask", json={"question": "What are competitors doing on Tashkent–Moscow?"}).json()
    assert r == fixture("ask_TAS-MOW")


def test_route_aliases(client):
    for q in ["Что происходит в Дубай?", "Dubay yo'nalishida nima bo'lyapti?", "tas-dxb", "DXB news"]:
        used = client.post("/api/ask", json={"question": q}).json()["facts_used"]
        assert {"type": "route", "id": "TAS-DXB"} in used, q


def test_airline_question(client):
    r = client.post("/api/ask", json={"question": "Что делает Аэрофлот?"}).json()
    assert r["mode"] == "fallback"
    assert r["facts_used"] == [{"type": "alert", "id": 1}, {"type": "event", "id": 1}, {"type": "event", "id": 2}]


def test_overview_when_nothing_matches(client):
    r = client.post("/api/ask", json={"question": "Как дела на рынке?"}).json()
    assert [f["id"] for f in r["facts_used"] if f["type"] == "alert"] == [1, 7, 6]
    assert len([f for f in r["facts_used"] if f["type"] == "event"]) == 5


def test_empty_question_is_422(client):
    assert client.post("/api/ask", json={"question": "   "}).status_code == 422


# ---------------------------------------------------------------- number guard

def test_guard_accepts_numbers_from_facts():
    facts = '{"flights_before": 14, "flights_after": 18, "fare_change_pct": -18, "fare_before_usd": 208.5, "share": 39.9}'
    assert unsupported_numbers("Рейсов: 14 → 18, тариф $208,5 (−18%), доля 39.9%; шаг 2.", [facts]) == []
    assert unsupported_numbers("Около 209 долларов", [facts]) == []  # rounding of 208.5


def test_guard_rejects_invented_numbers():
    facts = '{"flights_before": 14, "flights_after": 18}'
    assert unsupported_numbers("Выручка упадёт на 35% (около $1.2 млн)", [facts]) == [35.0, 1.2]


# ---------------------------------------------------------------- LLM path (stubbed, no network)

def _enable_llm(monkeypatch, text):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key-not-real")
    monkeypatch.setattr(advisor, "llm_answer", lambda question, facts, settings: text)


def test_llm_answer_used_when_numbers_check_out(client, monkeypatch):
    _enable_llm(monkeypatch, "ФАКТЫ (из данных):\n• Aeroflot: 14 → 18 рейсов, тариф 171 USD.\nДанные синтетические.")
    r = client.post("/api/ask", json={"question": BRIEF_QUESTION}).json()
    assert r["mode"] == "llm" and "171" in r["answer"]


def test_llm_answer_with_invented_number_falls_back(client, monkeypatch):
    _enable_llm(monkeypatch, "Aeroflot потеряет 45% выручки.")
    r = client.post("/api/ask", json={"question": BRIEF_QUESTION}).json()
    assert r == fixture("alert_brief_1")


def test_llm_failure_falls_back(client, monkeypatch):
    _enable_llm(monkeypatch, None)
    r = client.post("/api/ask", json={"question": BRIEF_QUESTION}).json()
    assert r["mode"] == "fallback"


def test_offline_with_key_but_no_network(client, monkeypatch):
    """A key is set but the API is unreachable: the real client errors, the answer still comes back."""
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key-not-real")
    monkeypatch.setenv("ANTHROPIC_BASE_URL", "http://127.0.0.1:9")  # closed port: connection refused
    monkeypatch.setattr(advisor, "_client", None)
    r = client.post("/api/ask", json={"question": BRIEF_QUESTION}).json()
    monkeypatch.setattr(advisor, "_client", None)
    assert r == fixture("alert_brief_1")


def test_alias_needs_word_start(client):
    r = client.post("/api/ask", json={"question": "Что изменилось за последние недели?"}).json()
    assert not any(f["type"] == "route" for f in r["facts_used"])
