"""Real-fare integration (Aviasales / Travelpayouts), tested without network on a sample payload."""

import json
import urllib.error
from pathlib import Path

from app.services import live_fares

SAMPLE = json.loads((Path(__file__).parent / "fixtures" / "travelpayouts" / "calendar_TAS-MOW_sample.json")
                    .read_text(encoding="utf-8"))


def _stub(monkeypatch, payload=SAMPLE, calls=None):
    monkeypatch.setenv("TRAVELPAYOUTS_TOKEN", "test-token-not-real")

    def fake_get(url, headers):
        if calls is not None:
            calls.append((url, headers))
        if isinstance(payload, Exception):
            raise payload
        return payload

    monkeypatch.setattr(live_fares, "_http_get", fake_get)


def test_disabled_without_token(client):
    r = client.get("/api/live-fares/TAS-MOW").json()
    assert r["enabled"] is False and r["airlines"] == [] and "TRAVELPAYOUTS_TOKEN" in r["error"]
    assert client.get("/health").json()["live_fares"].startswith("disabled")


def test_lowest_fare_per_airline(client, monkeypatch):
    calls = []
    _stub(monkeypatch, calls=calls)
    r = client.get("/api/live-fares/TAS-MOW?month=2027-01").json()
    assert r["enabled"] is True and r["data_mode"] == "live" and r["source"] == "travelpayouts"
    got = [(a["code"], a["min_fare_usd"], a["transfers"]) for a in r["airlines"]]
    # SU: min of 182/169; C6: the 158 offer is expired, so 176; HY: 205
    assert got == [("SU", 169, 0), ("C6", 176, 0), ("HY", 205, 0)]
    assert r["airlines"][0]["name"] == "Aeroflot" and r["lowest_fare_usd"] == 169
    url, headers = calls[0]
    assert "origin=TAS" in url and "destination=MOW" in url and "depart_date=2027-01" in url and "currency=usd" in url
    assert headers["X-Access-Token"] == "test-token-not-real"
    assert "test-token" not in url  # token goes in a header, never the URL


def test_results_are_cached(client, monkeypatch):
    calls = []
    _stub(monkeypatch, calls=calls)
    client.get("/api/live-fares/TAS-MOW?month=2027-01")
    client.get("/api/live-fares/TAS-MOW?month=2027-01")
    assert len(calls) == 1


def test_seoul_uses_city_code(client, monkeypatch):
    calls = []
    _stub(monkeypatch, payload={"success": True, "data": {}}, calls=calls)
    r = client.get("/api/live-fares/TAS-ICN?month=2027-01").json()
    assert "destination=SEL" in calls[0][0]
    assert r["airlines"] == [] and r["lowest_fare_usd"] is None and r["error"]


def test_all_routes(client, monkeypatch):
    calls = []
    _stub(monkeypatch, calls=calls)
    r = client.get("/api/live-fares?month=2027-01").json()
    assert len(r) == 8 and len(calls) == 8


def test_upstream_failure_is_502(client, monkeypatch):
    _stub(monkeypatch, payload=urllib.error.URLError("no network"))
    r = client.get("/api/live-fares/TAS-MOW?month=2027-01")
    assert r.status_code == 502 and "unreachable" in r.json()["detail"]


def test_upstream_error_payload_is_502(client, monkeypatch):
    _stub(monkeypatch, payload={"success": False, "data": None, "error": "Unauthorized"})
    assert client.get("/api/live-fares/TAS-MOW?month=2027-01").status_code == 502


def test_bad_inputs(client):
    assert client.get("/api/live-fares/TAS-XXX").status_code == 404
    assert client.get("/api/live-fares/TAS-MOW?month=2027-13").status_code == 422


def test_live_fares_do_not_touch_demo_data(client, monkeypatch):
    before = client.get("/api/alerts").json()
    _stub(monkeypatch)
    client.get("/api/live-fares?month=2027-01")
    assert client.get("/api/alerts").json() == before
