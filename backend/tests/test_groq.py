"""Groq provider (OpenAI-compatible): request shape, parsing and fallbacks. No network."""

import io
import json
import urllib.error

from app.core.config import get_settings
from app.services import advisor

MOSCOW_LLM = "ФАКТЫ (из данных):\n• Aeroflot: 14 → 18 рейсов в неделю, тариф 171 USD.\nДанные синтетические."


class _Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def _groq_env(monkeypatch):
    monkeypatch.setenv("AVIA_LLM_PROVIDER", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_not_real")
    monkeypatch.setenv("AVIA_LLM_MODEL", "openai/gpt-oss-20b")


def _stub(monkeypatch, payload=None, exc=None, seen=None):
    def fake_urlopen(req, timeout):
        if seen is not None:
            seen.append((req, timeout))
        if exc:
            raise exc
        return _Resp(json.dumps(payload).encode())

    monkeypatch.setattr("urllib.request.urlopen", fake_urlopen)


def _ok(text, finish="stop"):
    return {"choices": [{"message": {"role": "assistant", "content": text}, "finish_reason": finish}]}


def test_settings_select_groq(monkeypatch):
    _groq_env(monkeypatch)
    s = get_settings()
    assert (s.llm_provider, s.llm_model, s.llm_enabled) == ("groq", "openai/gpt-oss-20b", True)
    assert s.llm_base_url == "https://api.groq.com/openai/v1"


def test_groq_without_key_is_fallback(monkeypatch):
    monkeypatch.setenv("AVIA_LLM_PROVIDER", "groq")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x")  # another provider's key must not enable groq
    assert get_settings().llm_enabled is False


def test_groq_answer_used_and_request_shape(client, monkeypatch):
    _groq_env(monkeypatch)
    seen = []
    _stub(monkeypatch, _ok(MOSCOW_LLM), seen=seen)
    r = client.post("/api/ask", json={"question": "Что происходит на TAS-MOW?"}).json()
    assert r["mode"] == "llm" and "171" in r["answer"]
    req, _ = seen[0]
    assert req.full_url == "https://api.groq.com/openai/v1/chat/completions"
    assert req.get_header("Authorization") == "Bearer gsk_test_not_real"
    body = json.loads(req.data)
    assert body["model"] == "openai/gpt-oss-20b" and body["messages"][0]["role"] == "system"


def test_groq_invented_number_falls_back(client, monkeypatch):
    _groq_env(monkeypatch)
    _stub(monkeypatch, _ok("Aeroflot заберёт 45% пассажиров."))
    assert client.post("/api/ask", json={"question": "TAS-MOW?"}).json()["mode"] == "fallback"


def test_groq_http_error_falls_back(client, monkeypatch):
    _groq_env(monkeypatch)
    err = urllib.error.HTTPError("u", 401, "Unauthorized", {}, io.BytesIO(b'{"error":{"message":"Invalid API Key"}}'))
    _stub(monkeypatch, exc=err)
    assert client.post("/api/ask", json={"question": "TAS-MOW?"}).json()["mode"] == "fallback"


def test_groq_timeout_and_truncation_fall_back(client, monkeypatch):
    _groq_env(monkeypatch)
    _stub(monkeypatch, exc=TimeoutError("timed out"))
    assert client.post("/api/ask", json={"question": "TAS-MOW?"}).json()["mode"] == "fallback"
    _stub(monkeypatch, _ok(MOSCOW_LLM, finish="length"))
    assert client.post("/api/ask", json={"question": "TAS-MOW?"}).json()["mode"] == "fallback"


def test_health_reports_provider(client, monkeypatch):
    _groq_env(monkeypatch)
    h = client.get("/health").json()
    assert h["advisor_mode"] == "llm" and h["provider"] == "groq"
    assert "gsk_" not in json.dumps(h)


def test_share_change_in_pp_is_a_fact(client, monkeypatch):
    """The UI shows the seat-share change in p.p.; the LLM may quote it."""
    _groq_env(monkeypatch)
    _stub(monkeypatch, _ok("Доля HY в креслах: 39.9% → 36.6% (-3.3 п.п.). Данные синтетические."))
    r = client.post("/api/ask", json={"question": "Сигнал #1: что изменилось на TAS-MOW?"}).json()
    assert r["mode"] == "llm"


def test_groq_retries_once_on_short_rate_limit(client, monkeypatch):
    _groq_env(monkeypatch)
    monkeypatch.setattr("time.sleep", lambda s: None)
    calls = []

    def fake_urlopen(req, timeout):
        calls.append(1)
        if len(calls) == 1:
            raise urllib.error.HTTPError("u", 429, "Too Many Requests", {"retry-after": "1"}, io.BytesIO(b"{}"))
        return _Resp(json.dumps(_ok(MOSCOW_LLM)).encode())

    monkeypatch.setattr("urllib.request.urlopen", fake_urlopen)
    assert client.post("/api/ask", json={"question": "TAS-MOW?"}).json()["mode"] == "llm"
    assert len(calls) == 2


def test_groq_long_rate_limit_falls_back_without_waiting(client, monkeypatch):
    _groq_env(monkeypatch)
    err = urllib.error.HTTPError("u", 429, "Too Many Requests", {"retry-after": "30"}, io.BytesIO(b"{}"))
    _stub(monkeypatch, exc=err)
    assert client.post("/api/ask", json={"question": "TAS-MOW?"}).json()["mode"] == "fallback"
