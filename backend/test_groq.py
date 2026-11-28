"""Verify Groq credentials and JSON completions without printing secrets."""

import json
import os

from src.services.analysis_schemas import load_env_fallback
from src.services.groq_service import GROQ_DEFAULT_MODEL


def main() -> int:
    load_env_fallback()
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        print("Set GROQ_API_KEY in backend/.env or in the environment.")
        return 1

    model = os.getenv("GROQ_MODEL", "").strip() or GROQ_DEFAULT_MODEL
    try:
        import groq
    except ImportError:
        print("Install the backend requirements to run this check.")
        return 1

    stage = "authentication and model listing"
    try:
        with groq.Groq(api_key=api_key, timeout=12, max_retries=0) as client:
            models = client.models.list()
            print("Groq accepted the API key.")
            if not any(item.id == model for item in models.data):
                print(f"The configured model is unavailable to this key ({model}).")
                return 1

            stage = "JSON completion"
            response = client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": 'Return the JSON object {"ok": true}.'}],
                response_format={"type": "json_object"},
                max_tokens=500,
                temperature=0.1,
            )
            content = response.choices[0].message.content if response.choices else None
            try:
                payload = json.loads(content or "null")
            except ValueError:
                payload = None
            if not isinstance(payload, dict) or payload.get("ok") is not True:
                print("Groq returned an unexpected response to the JSON completion check.")
                return 1
    except groq.AuthenticationError:
        print("Groq rejected the API key (HTTP 401).")
        return 1
    except groq.APITimeoutError:
        print(f"Groq timed out during {stage}.")
        return 1
    except groq.APIConnectionError:
        print(f"Could not connect to Groq during {stage}.")
        return 1
    except groq.APIStatusError as error:
        print(f"Groq returned HTTP {error.status_code} during {stage}.")
        return 1

    print(f"Groq JSON completion passed using {model}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
