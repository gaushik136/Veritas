import pytest


@pytest.fixture(autouse=True)
def isolate_fallback_credentials(request, monkeypatch):
    if request.node.get_closest_marker("live") is None:
        monkeypatch.setenv("GEMINI_API_KEY", "")
        monkeypatch.setenv("GEMINI_MODEL", "gemini-3.1-flash-lite")
        monkeypatch.setenv("LLM_PRIMARY_PROVIDER", "groq")
        monkeypatch.setenv("LLM_FALLBACK_ENABLED", "false")
