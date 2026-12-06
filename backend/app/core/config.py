"""Runtime settings, read from the environment (and backend/.env if present)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")

# Tashkent time. Used for demo timestamps and for decision times.
TASHKENT = timezone(timedelta(hours=5))

# Fixed demo clock: the data is synthetic, so "now" is pinned to keep scores deterministic.
# The 14-day event window and alert created_at are measured from here.
DEMO_NOW = datetime(2026, 12, 5, 8, 0, 0, tzinfo=TASHKENT)

DEFAULT_MODEL = "claude-opus-5-5"
DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b"
DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1"


@dataclass(frozen=True)
class Settings:
    db_path: Path
    llm_provider: str  # "anthropic" or "groq"
    llm_model: str
    llm_timeout_s: float
    llm_enabled: bool
    llm_base_url: str = ""  # used by OpenAI-compatible providers (groq)


def get_settings() -> Settings:
    db = os.environ.get("AVIA_DB_PATH") or str(BACKEND_DIR / "data" / "avia_radar.db")
    provider = (os.environ.get("AVIA_LLM_PROVIDER") or "anthropic").strip().lower()
    if provider == "groq":
        has_key = bool(os.environ.get("GROQ_API_KEY"))
        default_model = DEFAULT_GROQ_MODEL
    else:
        provider = "anthropic"
        has_key = bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"))
        default_model = DEFAULT_MODEL
    enabled_flag = os.environ.get("AVIA_LLM_ENABLED", "").strip().lower()
    return Settings(
        db_path=Path(db),
        llm_provider=provider,
        llm_model=os.environ.get("AVIA_LLM_MODEL") or default_model,
        llm_timeout_s=float(os.environ.get("AVIA_LLM_TIMEOUT") or 12),
        llm_enabled=has_key and enabled_flag not in {"0", "false", "no", "off"},
        llm_base_url=(os.environ.get("GROQ_BASE_URL") or DEFAULT_GROQ_BASE_URL).rstrip("/"),
    )


def now_iso() -> str:
    """Real current time in Tashkent, ISO 8601 with offset (for decisions)."""
    return datetime.now(TASHKENT).replace(microsecond=0).isoformat()
