from __future__ import annotations

import base64
from datetime import datetime, timezone
import json
import logging
import os
import sys
import time
from pathlib import Path
from typing import Any
import uuid

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent))

from agent_zalan import clean_reply, create_book_assistant  # noqa: E402

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

MAX_MESSAGE_LENGTH = 1000
MAX_HISTORY_MESSAGES = 10
MAX_TOOL_USES = 5
CONVERSATION_TTL_SECONDS = 7 * 24 * 60 * 60
DEFAULT_LOCAL_ORIGIN = "http://localhost:5173"
ALLOWED_FIELDS = {"message", "conversationId"}

_DDB_TABLE = None


def _get_conversations_table():
    global _DDB_TABLE
    if _DDB_TABLE is not None:
        return _DDB_TABLE

    table_name = (os.environ.get("CONVERSATIONS_TABLE_NAME") or "").strip()
    if not table_name:
        raise RuntimeError("CONVERSATIONS_TABLE_NAME environment variable is not set.")

    region = (
        os.environ.get("AWS_REGION")
        or os.environ.get("AWS_DEFAULT_REGION")
        or "eu-central-1"
    )
    _DDB_TABLE = boto3.resource("dynamodb", region_name=region).Table(table_name)
    return _DDB_TABLE


def _cors_headers(request_origin: str | None) -> dict[str, str]:
    raw = (os.environ.get("ALLOWED_ORIGINS") or "").strip()
    allowed = [
        item.strip()
        for item in raw.split(",")
        if item.strip() and item.strip() != "*"
    ] or [DEFAULT_LOCAL_ORIGIN]

    origin = (request_origin or "").strip()
    matched = origin if origin in allowed else allowed[0]

    return {
        "Access-Control-Allow-Origin": matched,
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,x-api-key",
        "Access-Control-Allow-Methods": "POST,OPTIONS",
        "Vary": "Origin",
    }


def _json_response(
    status_code: int,
    body: dict[str, Any],
    request_origin: str | None,
) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {
            **_cors_headers(request_origin),
            "Content-Type": "application/json",
        },
        "body": json.dumps(body),
    }


def _error_response(
    status_code: int,
    message: str,
    request_origin: str | None,
    *,
    errors: list[str] | None = None,
    field_errors: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {"statusCode": status_code, "message": message}
    if errors:
        payload["errors"] = errors
    if field_errors:
        payload["fieldErrors"] = field_errors
    return _json_response(status_code, payload, request_origin)


def _parse_body(event: dict[str, Any]) -> dict[str, Any]:
    raw_body = event.get("body")
    if not raw_body or not isinstance(raw_body, str) or not raw_body.strip():
        raise ValueError("request body is required")

    if event.get("isBase64Encoded"):
        raw_body = base64.b64decode(raw_body).decode("utf-8")

    data = json.loads(raw_body)
    if not isinstance(data, dict):
        raise ValueError("request body must be a JSON object")
    return data


def _to_strands_messages(stored_messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    recent = stored_messages[-MAX_HISTORY_MESSAGES:]
    formatted: list[dict[str, Any]] = []
    for item in recent:
        role = item.get("role")
        content = item.get("content")
        if role in ("user", "assistant") and isinstance(content, str) and content:
            formatted.append({"role": role, "content": [{"text": content}]})

    # Bedrock Converse requires conversation history to start with a user turn.
    while formatted and formatted[0]["role"] != "user":
        formatted.pop(0)
    return formatted


def handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    headers = event.get("headers") or {}
    request_origin = headers.get("origin") or headers.get("Origin")

    if (event.get("httpMethod") or "").upper() == "OPTIONS":
        return {
            "statusCode": 204,
            "headers": _cors_headers(request_origin),
            "body": "",
        }

    try:
        try:
            body = _parse_body(event)
        except (ValueError, json.JSONDecodeError) as exc:
            return _error_response(
                400,
                "Invalid JSON body",
                request_origin,
                errors=[str(exc)],
            )

        unknown = [key for key in body.keys() if key not in ALLOWED_FIELDS]
        if unknown:
            return _error_response(
                400,
                "Validation failed",
                request_origin,
                errors=[f'unknown field "{k}" is not allowed' for k in unknown],
                field_errors=[
                    {"field": k, "message": f'unknown field "{k}" is not allowed'}
                    for k in unknown
                ],
            )

        raw_message = body.get("message")
        if not isinstance(raw_message, str) or not raw_message.strip():
            return _error_response(
                400,
                "Validation failed",
                request_origin,
                errors=["message is required"],
                field_errors=[{"field": "message", "message": "message is required"}],
            )

        if len(raw_message) > MAX_MESSAGE_LENGTH:
            err_msg = f"message must be at most {MAX_MESSAGE_LENGTH} characters"
            return _error_response(
                400,
                "Validation failed",
                request_origin,
                errors=[err_msg],
                field_errors=[{"field": "message", "message": err_msg}],
            )

        raw_conv_id = body.get("conversationId")
        if raw_conv_id is not None:
            if (
                not isinstance(raw_conv_id, str)
                or not raw_conv_id.strip()
                or len(raw_conv_id) > 128
            ):
                err_msg = "conversationId must be a non-empty string up to 128 characters"
                return _error_response(
                    400,
                    "Validation failed",
                    request_origin,
                    errors=[err_msg],
                    field_errors=[{"field": "conversationId", "message": err_msg}],
                )
            conversation_id = raw_conv_id.strip()
        else:
            conversation_id = str(uuid.uuid4())

        table = _get_conversations_table()
        existing_item = table.get_item(Key={"conversationId": conversation_id}).get(
            "Item"
        )
        stored_messages: list[dict[str, Any]] = (
            list(existing_item.get("messages", [])) if existing_item else []
        )

        strands_history = _to_strands_messages(stored_messages)
        agent = create_book_assistant(
            messages=strands_history or None,
            max_tool_uses=MAX_TOOL_USES,
        )

        raw_answer = str(agent(raw_message.strip()))
        answer = clean_reply(raw_answer) or "Sorry, I could not generate an answer."

        now_iso = datetime.now(timezone.utc).isoformat()
        updated_messages = [
            *stored_messages,
            {"role": "user", "content": raw_message.strip(), "createdAt": now_iso},
            {"role": "assistant", "content": answer, "createdAt": now_iso},
        ][-40:]

        table.put_item(
            Item={
                "conversationId": conversation_id,
                "messages": updated_messages,
                "updatedAt": now_iso,
                "ttl": int(time.time()) + CONVERSATION_TTL_SECONDS,
            }
        )

        return _json_response(
            200,
            {"answer": answer, "conversationId": conversation_id},
            request_origin,
        )
    except Exception:
        logger.exception("Unhandled error in chat Lambda handler")
        return _error_response(
            500,
            "Sorry, the assistant could not answer right now. Please try again in a moment.",
            request_origin,
        )
