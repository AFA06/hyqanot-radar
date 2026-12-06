"""Regenerate the synthetic database from scratch (wipes decisions).

Usage: python generate_data.py
The API also creates the database automatically on startup if it is missing.
"""

from app.core.config import get_settings
from app.core.db import session
from app.services.lifecycle import build_database
from app.services import views

if __name__ == "__main__":
    path = get_settings().db_path
    build_database(path)
    with session(path) as conn:
        alerts = views.alerts(conn)
    print(f"Database written to {path}")
    for a in alerts:
        print(f"  alert #{a['id']}: {a['route_id']} {a['airline_code']} {a['type']} "
              f"score={a['threat_score']} severity={a['severity']}")
