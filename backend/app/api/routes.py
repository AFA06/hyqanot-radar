"""HTTP endpoints. Shapes follow the team plan section 4 and frontend/docs/CONTRACT_NOTES.md."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from app.core.config import get_settings, now_iso
from app.core.db import session
from app.services import advisor, live_fares, views
from app.services.lifecycle import NotFound, apply_scenario, build_database

router = APIRouter(prefix="/api")


def _db():
    return session(get_settings().db_path)


@router.get("/summary")
def get_summary() -> dict:
    with _db() as conn:
        return views.summary(conn)


@router.get("/routes")
def get_routes() -> list[dict]:
    with _db() as conn:
        return views.routes(conn)


@router.get("/routes/{route_id}")
def get_route(route_id: str) -> dict:
    with _db() as conn:
        detail = views.route_detail(conn, route_id)
    if detail is None:
        raise HTTPException(404, f"Unknown route {route_id}")
    return detail


@router.get("/events")
def get_events(route_id: str | None = None, limit: int = Query(20, ge=1, le=1000)) -> list[dict]:
    with _db() as conn:
        return views.events(conn, route_id=route_id or None, limit=limit)


@router.get("/alerts")
def get_alerts(status: Literal["new", "accepted", "ignored"] | None = None) -> list[dict]:
    with _db() as conn:
        return views.alerts(conn, status=status)


class DecisionRequest(BaseModel):
    decision: Literal["accepted", "ignored"]
    note: str | None = Field(default=None, max_length=2000)
    user: str = Field(default="analyst", max_length=100)


@router.post("/alerts/{alert_id}/decision")
def post_decision(alert_id: int, body: DecisionRequest) -> dict:
    with _db() as conn:
        cur = conn.execute(
            "UPDATE alerts SET status = ?, decided_by = ?, decided_at = ?, note = ? WHERE id = ?",
            (body.decision, body.user or "analyst", now_iso(), body.note or None, alert_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, f"Unknown alert {alert_id}")
        return views.alert(conn, alert_id)


class AskRequest(BaseModel):
    question: str = Field(max_length=2000)

    @field_validator("question")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("question must not be empty")
        return v.strip()


@router.post("/ask")
def post_ask(body: AskRequest) -> dict:
    with _db() as conn:
        return advisor.ask(conn, body.question, get_settings())


# ---------------------------------------------------------------- real fares (side by side)

MONTH = r"^\d{4}-(0[1-9]|1[0-2])$"


def _live_for(route_ids: list[str], month: str | None) -> list[dict]:
    with _db() as conn:
        names = {r["code"]: r["name"] for r in conn.execute("SELECT code, name FROM airlines")}
    try:
        return [live_fares.route_fares(rid, names, month) for rid in route_ids]
    except live_fares.UpstreamError as exc:
        raise HTTPException(502, str(exc)) from exc


@router.get("/live-fares")
def get_live_fares(month: str | None = Query(None, pattern=MONTH)) -> list[dict]:
    """Real lowest fares per airline from Aviasales for every route. Not used by detection."""
    with _db() as conn:
        route_ids = [r["id"] for r in conn.execute("SELECT id FROM routes ORDER BY sort_order")]
    return _live_for(route_ids, month)


@router.get("/live-fares/{route_id}")
def get_live_fares_route(route_id: str, month: str | None = Query(None, pattern=MONTH)) -> dict:
    with _db() as conn:
        if not conn.execute("SELECT 1 FROM routes WHERE id = ?", (route_id,)).fetchone():
            raise HTTPException(404, f"Unknown route {route_id}")
    return _live_for([route_id], month)[0]


# ---------------------------------------------------------------- demo helpers (P5, P6)

@router.post("/demo/reset")
def post_reset() -> dict:
    """Regenerate the synthetic database. All decisions and scenario edits are wiped."""
    build_database(get_settings().db_path)
    return {"ok": True}


class ScenarioRequest(BaseModel):
    route_id: str
    airline_code: str
    flights_per_week: int = Field(ge=0, le=500)
    min_fare_usd: float | None = Field(default=None, ge=0)
    seats_per_flight: int | None = Field(default=None, ge=1, le=1000)


@router.post("/demo/scenario")
def post_scenario(body: ScenarioRequest) -> dict | None:
    """Overwrite the latest week for one carrier, re-run detection, return its alert (or null)."""
    db_path = get_settings().db_path
    try:
        alert_id = apply_scenario(db_path, body.route_id, body.airline_code, body.flights_per_week,
                                  body.min_fare_usd, body.seats_per_flight)
    except NotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    if alert_id is None:
        return None
    with session(db_path) as conn:
        return views.alert(conn, alert_id)
