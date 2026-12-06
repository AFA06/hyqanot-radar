"""The planted demo scenarios (team plan section 2) produce the agreed alerts (handoff section 4)."""

from app.services.scoring import evaluate, pct_change


def by_route(alerts):
    return {a["route_id"]: a for a in alerts}


def test_scenario_1_moscow_is_high(client):
    a = by_route(client.get("/api/alerts").json())["TAS-MOW"]
    assert (a["airline_code"], a["type"], a["severity"], a["threat_score"]) == ("SU", "capacity_increase", "high", 72)
    m = a["metrics"]
    assert (m["flights_before"], m["flights_after"], m["flights_change_pct"]) == (14, 18, 28.6)
    assert (m["fare_before_usd"], m["fare_after_usd"], m["fare_change_pct"]) == (208.5, 171, -18)
    assert (m["hy_capacity_share_before_pct"], m["hy_capacity_share_after_pct"]) == (39.9, 36.6)
    assert a["score_components"] == {"capacity_part": 28.6, "price_part": 27, "share_part": 6.6, "event_part": 10}


def test_scenario_2_dubai_new_entrant_is_medium(client):
    a = by_route(client.get("/api/alerts").json())["TAS-DXB"]
    assert (a["airline_code"], a["type"], a["severity"], a["threat_score"]) == ("C6", "new_entrant", "medium", 61)
    m = a["metrics"]
    assert m["flights_before"] == 0 and m["flights_after"] == 4
    assert m["flights_change_pct"] is None  # no division by zero
    assert m["fare_before_usd"] is None and m["fare_change_pct"] is None and m["fare_after_usd"] == 199
    assert a["score_components"]["capacity_part"] == 40  # P1


def test_scenario_3_istanbul_cut_is_opportunity(client):
    a = by_route(client.get("/api/alerts").json())["TAS-IST"]
    assert (a["airline_code"], a["type"], a["severity"], a["threat_score"]) == ("TK", "capacity_cut", "opportunity", 10)


def test_quiet_routes_have_no_alerts(client):
    alerts = client.get("/api/alerts").json()
    assert sorted(a["route_id"] for a in alerts) == ["TAS-DXB", "TAS-IST", "TAS-MOW"]
    routes = {r["route_id"]: r for r in client.get("/api/routes").json()}
    for rid in ["TAS-LED", "TAS-ALA", "TAS-ICN", "TAS-DEL", "TAS-JED"]:
        assert routes[rid]["status"] == "normal" and routes[rid]["max_threat_score"] is None


def test_score_components_sum_to_score(client):
    for a in client.get("/api/alerts").json():
        assert round(sum(a["score_components"].values())) == a["threat_score"]


def test_rules_on_edges():
    assert pct_change(0, 4) is None
    # +3 flights alone triggers capacity_increase even below 20%
    assert evaluate(20, 23, 100, 100, 50, 50, False).type == "capacity_increase"
    # price drop of exactly 10% fires; 9.9% does not
    assert evaluate(10, 10, 100, 90, 50, 50, False).type == "price_drop"
    assert evaluate(10, 10, 100, 90.1, 50, 50, False).type is None
    # a cut wins over a price drop and is always an opportunity
    ev = evaluate(10, 8, 100, 50, 50, 55, True)
    assert (ev.type, ev.severity) == ("capacity_cut", "opportunity")
