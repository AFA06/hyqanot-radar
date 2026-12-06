from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import get_settings
from app.services import live_fares
from app.services.lifecycle import ensure_database

ALLOWED_ORIGINS = [
    "http://localhost:5173",  # Vite dev server
    "http://127.0.0.1:5173",
    "http://localhost:4173",  # Vite preview
    "http://127.0.0.1:4173",
]


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    ensure_database(settings.db_path)
    logging.getLogger("avia_radar").info(
        "DB %s · advisor %s", settings.db_path,
        f"LLM ({settings.llm_provider}: {settings.llm_model})" if settings.llm_enabled else "fallback (no API key)",
    )
    yield


def create_app() -> FastAPI:
    logging.basicConfig(level=logging.INFO)
    app = FastAPI(title="AVIA RADAR API", version="0.1.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["*"], allow_headers=["*"],
    )
    app.include_router(router)

    @app.get("/health")
    def health() -> dict:
        s = get_settings()
        return {"ok": True, "advisor_mode": "llm" if s.llm_enabled else "fallback",
                "provider": s.llm_provider, "model": s.llm_model,
                "live_fares": "enabled" if live_fares.enabled() else "disabled (no TRAVELPAYOUTS_TOKEN)"}

    return app
