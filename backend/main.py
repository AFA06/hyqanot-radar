"""Entry point: `uvicorn main:app --port 8000` from the backend/ folder."""

from app.api.app import create_app

app = create_app()
