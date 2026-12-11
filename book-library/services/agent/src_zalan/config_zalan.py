from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

import boto3

_ENV_LOADED = False
_CACHED_API_KEY: str | None = None


def load_local_env() -> None:
    """Load key=value pairs from services/agent/.env if not already set in os.environ."""
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    _ENV_LOADED = True

    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.is_file():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


@dataclass(frozen=True)
class AgentApiConfig:
    api_url: str
    api_key: str


def _resolve_api_key_from_id(key_id: str) -> str:
    global _CACHED_API_KEY
    if _CACHED_API_KEY:
        return _CACHED_API_KEY

    region = (
        os.environ.get("AWS_REGION")
        or os.environ.get("AWS_DEFAULT_REGION")
        or "eu-central-1"
    )
    client = boto3.client("apigateway", region_name=region)
    response = client.get_api_key(apiKey=key_id, includeValue=True)
    value = (response.get("value") or "").strip()
    if not value:
        raise RuntimeError(f"API Gateway key '{key_id}' has no value.")
    _CACHED_API_KEY = value
    return value


def get_api_config() -> AgentApiConfig:
    """Read backend URL and API key from environment variables, .env, or API Gateway Key ID."""
    load_local_env()

    api_url = (
        os.environ.get("BOOK_LIBRARY_API_URL")
        or os.environ.get("API_URL")
        or ""
    ).strip().rstrip("/")
    api_key = (
        os.environ.get("BOOK_LIBRARY_API_KEY")
        or os.environ.get("API_KEY")
        or ""
    ).strip()

    if not api_key:
        key_id = (os.environ.get("BOOK_LIBRARY_API_KEY_ID") or "").strip()
        if key_id:
            api_key = _resolve_api_key_from_id(key_id)

    if not api_url:
        raise RuntimeError(
            "BOOK_LIBRARY_API_URL is not configured. Set it in environment or services/agent/.env."
        )
    if not api_key:
        raise RuntimeError(
            "BOOK_LIBRARY_API_KEY or BOOK_LIBRARY_API_KEY_ID is not configured."
        )

    return AgentApiConfig(api_url=api_url, api_key=api_key)
