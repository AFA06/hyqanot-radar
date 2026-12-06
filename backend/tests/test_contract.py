"""Our responses equal the frontend's reference mocks (frontend/mock/*.json on feat/frontend),
so switching the frontend to the backend changes no number on screen."""

from conftest import fixture

TIMESTAMPS = {"last_updated", "created_at"}  # we send a timezone; the mocks do not


def test_summary(client):
    got, ref = client.get("/api/summary").json(), fixture("summary")
    assert {k: v for k, v in got.items() if k not in TIMESTAMPS} == {k: v for k, v in ref.items() if k not in TIMESTAMPS}
    assert got["last_updated"].startswith(ref["last_updated"])


def test_routes(client):
    assert client.get("/api/routes").json() == fixture("routes")


def test_events(client):
    assert client.get("/api/events").json() == fixture("events")
    assert [e["id"] for e in client.get("/api/events?route_id=TAS-MOW&limit=1").json()] == [2]


def test_alerts_match_reference(client):
    got = client.get("/api/alerts").json()
    ref = fixture("alerts")
    assert [a["id"] for a in got] == [a["id"] for a in ref]
    for g, r in zip(got, ref):
        for key, value in r.items():
            if key not in TIMESTAMPS:
                assert g[key] == value, (g["id"], key)
        assert g["explanation_mode"] == "fallback"  # P2


def test_alerts_status_filter(client):
    assert len(client.get("/api/alerts?status=new").json()) == 3
    assert client.get("/api/alerts?status=accepted").json() == []
    assert client.get("/api/alerts?status=bogus").status_code == 422


def test_route_detail(client):
    got, ref = client.get("/api/routes/TAS-MOW").json(), fixture("route_TAS-MOW")
    for key in ("route_id", "city_name", "airlines", "history", "events"):
        assert got[key] == ref[key], key
    assert [a["id"] for a in got["alerts"]] == [1]


def test_new_entrant_history_has_only_flown_weeks(client):
    hist = client.get("/api/routes/TAS-DXB").json()["history"]
    assert [h["week_start"] for h in hist if h["airline_code"] == "C6"] == ["2026-11-30"]


def test_unknown_route_is_404(client):
    assert client.get("/api/routes/TAS-XXX").status_code == 404


def test_cors_allows_vite_dev_server(client):
    r = client.options("/api/summary", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"})
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"
