"""Analyst decisions persist, survive restarts, and follow the re-detection rules."""

from fastapi.testclient import TestClient


def test_accept_persists_and_updates_counts(client):
    r = client.post("/api/alerts/1/decision",
                    json={"decision": "accepted", "note": "Передать в отдел управления доходами", "user": "analyst"})
    assert r.status_code == 200
    a = r.json()
    assert a["status"] == "accepted" and a["decided_by"] == "analyst" and a["decided_at"]
    assert a["note"] == "Передать в отдел управления доходами"
    assert client.get("/api/summary").json()["open_alerts"]["high"] == 0
    assert [x["id"] for x in client.get("/api/alerts?status=new").json()] == [7, 6]


def test_decision_survives_backend_restart(client, db_path):
    client.post("/api/alerts/7/decision", json={"decision": "ignored", "note": "", "user": "analyst"})
    from main import app

    with TestClient(app) as restarted:  # startup re-runs detection on the same database
        a = next(x for x in restarted.get("/api/alerts").json() if x["id"] == 7)
    assert a["status"] == "ignored" and a["note"] is None


def test_bad_decision_requests(client):
    assert client.post("/api/alerts/999/decision", json={"decision": "accepted"}).status_code == 404
    assert client.post("/api/alerts/1/decision", json={"decision": "maybe"}).status_code == 422


def test_scenario_change_reopens_decided_alert(client):
    client.post("/api/alerts/1/decision", json={"decision": "accepted", "note": "ok"})
    r = client.post("/api/demo/scenario", json={"route_id": "TAS-MOW", "airline_code": "SU",
                                                "flights_per_week": 22, "min_fare_usd": 171, "seats_per_flight": None})
    a = r.json()
    assert a["id"] == 1 and a["status"] == "new" and a["note"] is None
    assert a["metrics"]["flights_after"] == 22 and a["threat_score"] > 72


def test_scenario_back_to_normal_removes_alert(client):
    r = client.post("/api/demo/scenario", json={"route_id": "TAS-MOW", "airline_code": "SU",
                                                "flights_per_week": 14, "min_fare_usd": 209, "seats_per_flight": None})
    assert r.status_code == 200 and r.json() is None
    assert client.get("/api/routes/TAS-MOW").json()["alerts"] == []
    hist = client.get("/api/routes/TAS-MOW").json()["history"]
    assert len(hist) == 48  # earlier weeks untouched, latest week edited in place


def test_scenario_unknown_route_is_404(client):
    r = client.post("/api/demo/scenario", json={"route_id": "TAS-XXX", "airline_code": "SU", "flights_per_week": 1})
    assert r.status_code == 404


def test_reset_wipes_decisions_and_scenarios(client):
    client.post("/api/alerts/1/decision", json={"decision": "accepted"})
    client.post("/api/demo/scenario", json={"route_id": "TAS-ALA", "airline_code": "KC", "flights_per_week": 14})
    assert client.post("/api/demo/reset").json() == {"ok": True}
    alerts = client.get("/api/alerts").json()
    assert [(a["id"], a["status"]) for a in alerts] == [(1, "new"), (7, "new"), (6, "new")]
