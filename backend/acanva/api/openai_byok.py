"""Request-scoped OpenAI BYOK helpers (embeddings / RAG).

Clients may send ``X-OpenAI-Api-Key`` so the key stays in the browser
(sessionStorage) and is never shared via env-mgmt GET across sessions.
Server ``OPENAI_API_KEY`` remains an optional deploy-time fallback.
"""

from __future__ import annotations

import os
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Iterator, Optional

from fastapi import Request

OPENAI_API_KEY_HEADER = "X-OpenAI-Api-Key"

_request_openai_api_key: ContextVar[Optional[str]] = ContextVar(
    "request_openai_api_key", default=None
)


def extract_openai_api_key_from_request(request: Optional[Request]) -> Optional[str]:
    if request is None:
        return None
    raw = request.headers.get(OPENAI_API_KEY_HEADER) or request.headers.get(
        OPENAI_API_KEY_HEADER.lower()
    )
    if raw is None:
        return None
    key = str(raw).strip().strip("'\"")
    return key or None


def get_request_openai_api_key() -> Optional[str]:
    return _request_openai_api_key.get()


def set_request_openai_api_key(key: Optional[str]):
    return _request_openai_api_key.set(key)


def reset_request_openai_api_key(token) -> None:
    _request_openai_api_key.reset(token)


@contextmanager
def use_openai_api_key(key: Optional[str]) -> Iterator[None]:
    token = set_request_openai_api_key(key)
    try:
        yield
    finally:
        reset_request_openai_api_key(token)


def resolve_openai_api_key(request: Optional[Request] = None) -> str:
    """Prefer request header / context, then process env (deploy default)."""
    header_key = extract_openai_api_key_from_request(request)
    if header_key:
        return header_key
    scoped = get_request_openai_api_key()
    if scoped:
        return scoped.strip().strip("'\"")
    return (os.getenv("OPENAI_API_KEY") or "").strip().strip("'\"")
