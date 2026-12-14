from __future__ import annotations

import threading
from typing import Any
from urllib.parse import quote

import httpx
from strands import tool

from config_zalan import get_api_config

VALID_BOOK_STATUSES = ("to_read", "reading", "finished")
TITLE_MAX_LEN = 200
AUTHOR_MAX_LEN = 200
NOTES_MAX_LEN = 2000
REQUEST_TIMEOUT_SECONDS = 10.0

_THREAD_LOCAL = threading.local()


def _get_http_client() -> httpx.Client:
    """Reuse a thread-local persistent HTTP client across tool calls."""
    client: httpx.Client | None = getattr(_THREAD_LOCAL, "client", None)
    if client is None or client.is_closed:
        client = httpx.Client(timeout=REQUEST_TIMEOUT_SECONDS)
        _THREAD_LOCAL.client = client
    return client


def _error_result(message: str, status_code: int | None = None) -> dict[str, Any]:
    result: dict[str, Any] = {"error": True, "message": message}
    if status_code is not None:
        result["status_code"] = status_code
    return result


def _parse_http_error(response: httpx.Response) -> dict[str, Any]:
    message = f"Backend returned HTTP {response.status_code}"
    try:
        data = response.json()
        if isinstance(data, dict):
            msg = data.get("message")
            errors = data.get("errors")
            if isinstance(errors, list) and errors:
                formatted = ", ".join(
                    item.get("message", str(item)) if isinstance(item, dict) else str(item)
                    for item in errors
                )
                message = f"{msg}: {formatted}" if msg else formatted
            elif isinstance(msg, str) and msg.strip():
                message = msg.strip()
    except ValueError:
        pass
    return _error_result(message, status_code=response.status_code)


def _request_api(
    method: str,
    path: str,
    *,
    params: dict[str, str] | None = None,
    json_body: dict[str, Any] | None = None,
) -> tuple[bool, Any]:
    try:
        cfg = get_api_config()
    except RuntimeError as exc:
        return False, _error_result(str(exc))

    headers = {"x-api-key": cfg.api_key}
    if json_body is not None:
        headers["Content-Type"] = "application/json"

    url = f"{cfg.api_url}{path}"
    try:
        client = _get_http_client()
        response = client.request(
            method=method,
            url=url,
            headers=headers,
            params=params,
            json=json_body,
        )
    except httpx.RequestError as exc:
        return False, _error_result(f"Network error contacting backend: {exc}")

    if not response.is_success:
        return False, _parse_http_error(response)

    if response.status_code == 204 or not response.content:
        return True, None

    try:
        return True, response.json()
    except ValueError:
        return False, _error_result(
            "Backend returned invalid JSON.", status_code=response.status_code
        )


def _unwrap_book(data: Any) -> Any:
    if isinstance(data, dict) and "book" in data:
        return data["book"]
    return data


@tool
def list_books(status: str | None = None) -> dict[str, Any]:
    """List books from the user's library.

    Args:
        status: Optional reading status filter. When provided, must be one of
            'to_read', 'reading', or 'finished'. Omit or pass None to list all books.

    Returns:
        A dictionary containing 'books' (a list of book objects) and 'count',
        or an error dictionary if the request fails.
    """
    params: dict[str, str] = {}
    if status is not None and status.strip():
        normalized = status.strip()
        if normalized not in VALID_BOOK_STATUSES:
            return _error_result(
                f"Invalid status '{normalized}'. Must be one of: {', '.join(VALID_BOOK_STATUSES)}."
            )
        params["status"] = normalized

    ok, data = _request_api("GET", "/books", params=params or None)
    if not ok:
        return data

    books = data if isinstance(data, list) else data.get("books", [])
    return {"books": books, "count": len(books)}


@tool
def get_book(book_id: str) -> dict[str, Any]:
    """Get a single book from the user's library by its bookId.

    Args:
        book_id: The unique bookId string of the book to retrieve.

    Returns:
        A dictionary containing the 'book' object, or an error dictionary if not found.
    """
    clean_id = book_id.strip()
    if not clean_id:
        return _error_result("book_id is required.")

    ok, data = _request_api("GET", f"/books/{quote(clean_id, safe='')}")
    if not ok:
        return data

    return {"book": _unwrap_book(data)}


@tool
def add_book(
    title: str,
    author: str,
    status: str = "to_read",
    notes: str | None = None,
) -> dict[str, Any]:
    """Add a new book to the user's library.

    Args:
        title: Book title (1 to 200 characters, required).
        author: Book author (1 to 200 characters, required).
        status: Initial reading status ('to_read', 'reading', or 'finished').
            Defaults to 'to_read'.
        notes: Optional reading notes (up to 2000 characters).

    Returns:
        A dictionary containing the newly created 'book' object,
        or an error dictionary if validation or the request fails.
    """
    clean_title = title.strip()
    clean_author = author.strip()
    clean_status = status.strip() if status else "to_read"

    if not clean_title or len(clean_title) > TITLE_MAX_LEN:
        return _error_result(f"title must be between 1 and {TITLE_MAX_LEN} characters.")
    if not clean_author or len(clean_author) > AUTHOR_MAX_LEN:
        return _error_result(f"author must be between 1 and {AUTHOR_MAX_LEN} characters.")
    if clean_status not in VALID_BOOK_STATUSES:
        return _error_result(
            f"status must be one of: {', '.join(VALID_BOOK_STATUSES)}."
        )

    payload: dict[str, Any] = {
        "title": clean_title,
        "author": clean_author,
        "status": clean_status,
    }
    if notes is not None and notes.strip():
        if len(notes) > NOTES_MAX_LEN:
            return _error_result(f"notes must be at most {NOTES_MAX_LEN} characters.")
        payload["notes"] = notes.strip()

    ok, data = _request_api("POST", "/books", json_body=payload)
    if not ok:
        return data

    return {"book": _unwrap_book(data)}


@tool
def update_book(
    book_id: str,
    title: str | None = None,
    author: str | None = None,
    status: str | None = None,
    notes: str | None = None,
) -> dict[str, Any]:
    """Update an existing book in the user's library.

    If you only know the book's title or author, call list_books first to find its bookId.

    Args:
        book_id: The unique bookId string of the book to update.
        title: Optional new title (1 to 200 characters).
        author: Optional new author (1 to 200 characters).
        status: Optional new status ('to_read', 'reading', or 'finished').
        notes: Optional new notes (up to 2000 characters).

    Returns:
        A dictionary containing the updated 'book' object,
        or an error dictionary if validation or the request fails.
    """
    clean_id = book_id.strip()
    if not clean_id:
        return _error_result("book_id is required.")

    payload: dict[str, Any] = {}
    if title is not None:
        clean_title = title.strip()
        if not clean_title or len(clean_title) > TITLE_MAX_LEN:
            return _error_result(
                f"title must be between 1 and {TITLE_MAX_LEN} characters."
            )
        payload["title"] = clean_title
    if author is not None:
        clean_author = author.strip()
        if not clean_author or len(clean_author) > AUTHOR_MAX_LEN:
            return _error_result(
                f"author must be between 1 and {AUTHOR_MAX_LEN} characters."
            )
        payload["author"] = clean_author
    if status is not None:
        clean_status = status.strip()
        if clean_status not in VALID_BOOK_STATUSES:
            return _error_result(
                f"status must be one of: {', '.join(VALID_BOOK_STATUSES)}."
            )
        payload["status"] = clean_status
    if notes is not None:
        if len(notes) > NOTES_MAX_LEN:
            return _error_result(f"notes must be at most {NOTES_MAX_LEN} characters.")
        payload["notes"] = notes.strip()

    if not payload:
        return _error_result(
            "Provide at least one field to update (title, author, status, or notes)."
        )

    ok, data = _request_api(
        "PUT", f"/books/{quote(clean_id, safe='')}", json_body=payload
    )
    if not ok:
        return data

    return {"book": _unwrap_book(data)}


@tool
def delete_book(book_id: str, confirmed: bool = False) -> dict[str, Any]:
    """Delete a book from the user's library.

    IMPORTANT SAFETY RULE: Never pass confirmed=True unless the user has explicitly
    confirmed in this conversation that they want to delete this specific book.
    If the user has not confirmed yet, ask them first before calling with confirmed=True.

    Args:
        book_id: The unique bookId string of the book to delete.
        confirmed: Must be True only after the user explicitly says yes to deleting
            this book. Defaults to False, which prevents accidental deletion.

    Returns:
        A dictionary indicating whether the book was deleted, or asking for confirmation.
    """
    clean_id = book_id.strip()
    if not clean_id:
        return _error_result("book_id is required.")

    if not confirmed:
        return {
            "deleted": False,
            "confirmation_required": True,
            "book_id": clean_id,
            "message": "Deletion not executed because confirmed is False. Ask the user for explicit confirmation first.",
        }

    ok, data = _request_api("DELETE", f"/books/{quote(clean_id, safe='')}")
    if not ok:
        return data

    return {"deleted": True, "book_id": clean_id}
