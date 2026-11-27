"""Test Groq API connection and configuration using the official Groq SDK.

Security: Never prints or logs the API key or any secrets.
"""
import os
import sys
from pathlib import Path


def load_env() -> dict[str, str]:
    env_vars = {}
    env_path = Path(__file__).resolve().parent / ".env"
    if env_path.is_file():
        try:
            for line in env_path.read_text(encoding="utf-8-sig").splitlines():
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    k = k.strip()
                    v = v.strip().strip("'\"")
                    env_vars[k] = v
                    os.environ.setdefault(k, v)
        except Exception:
            pass
    return env_vars


def sanitize_message(msg: str, secret: str) -> str:
    if secret and secret in msg:
        msg = msg.replace(secret, "[REDACTED]")
    return msg


def main():
    env_vars = load_env()
    api_key = os.environ.get("GROQ_API_KEY") or env_vars.get("GROQ_API_KEY", "")
    model = os.environ.get("GROQ_MODEL") or env_vars.get("GROQ_MODEL", "")

    key_found = bool(api_key.strip())

    sdk_installed = False
    groq_mod = None
    try:
        import groq
        groq_mod = groq
        sdk_installed = True
    except ImportError:
        sdk_installed = False

    auth_success = False
    model_available = False
    test_response_success = False
    error_details = None
    response_text = ""

    if not key_found:
        error_details = "GROQ_API_KEY is not configured in backend/.env"
    elif not model:
        error_details = "GROQ_MODEL is not configured in backend/.env"
    elif not sdk_installed:
        error_details = "The groq SDK is not installed. Run: pip install groq"
    else:
        try:
            client = groq_mod.Groq(api_key=api_key.strip())

            # Send a test chat completion request
            chat_completion = client.chat.completions.create(
                messages=[
                    {
                        "role": "user",
                        "content": "Respond with the word SUCCESS only.",
                    }
                ],
                model=model,
                max_tokens=10,
                temperature=0.0,
            )

            auth_success = True
            model_available = True

            if chat_completion.choices:
                msg = chat_completion.choices[0].message.content or ""
                if msg.strip():
                    test_response_success = True
                    response_text = msg.strip()
                else:
                    error_details = "Received an empty response from model."
            else:
                error_details = "No completion choices returned by model."

        except groq_mod.AuthenticationError as exc:
            auth_success = False
            error_details = f"Authentication failed: {sanitize_message(str(exc), api_key)}"
        except groq_mod.NotFoundError as exc:
            auth_success = True
            model_available = False
            error_details = f"Model unavailable (404): {sanitize_message(str(exc), api_key)}"
        except groq_mod.BadRequestError as exc:
            auth_success = True
            error_details = f"Bad request: {sanitize_message(str(exc), api_key)}"
        except Exception as exc:
            err_str = str(exc)
            if "401" in err_str:
                auth_success = False
            elif "404" in err_str:
                auth_success = True
                model_available = False
            error_details = sanitize_message(err_str, api_key)

    # Output structured report
    print("--- DIAGNOSTIC RESULTS ---")
    print(f"API key configuration: {'Found' if key_found else 'Missing'}")
    print(f"Configured model: {model}")
    print(f"Groq SDK: {'Installed' if sdk_installed else 'Missing'}")
    print(f"API authentication: {'Successful' if auth_success else 'Failed'}")
    print(f"Model availability: {'Available' if model_available else 'Unavailable'}")
    print(f"Test response: {'Successful' if test_response_success else 'Failed'}")
    if response_text:
        print(f"Response content: {response_text}")
    if error_details:
        print(f"Error details: {error_details}")
    print("--------------------------")

    if auth_success and model_available and test_response_success:
        print("GROQ API CONNECTION SUCCESSFUL")
    else:
        print("GROQ API CONNECTION FAILED")


if __name__ == "__main__":
    main()
