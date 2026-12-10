#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${API_URL:-}" ]]; then
  echo "Error: API_URL environment variable is required." >&2
  exit 1
fi

if [[ -z "${API_KEY:-}" ]]; then
  echo "Error: API_KEY environment variable is required." >&2
  exit 1
fi

BASE_URL="${API_URL%/}"
TMP_DIR="$(mktemp -d)"
CREATED_BOOK_ID=""

cleanup() {
  if [[ -n "${CREATED_BOOK_ID}" ]]; then
    curl -sS -o /dev/null -X DELETE \
      -H "x-api-key: ${API_KEY}" \
      "${BASE_URL}/books/${CREATED_BOOK_ID}" || true
  fi
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

request() {
  local method="$1"
  local url="$2"
  local body="${3:-}"
  local include_key="${4:-true}"
  local out_file="${TMP_DIR}/response.json"

  local -a args=(
    -sS
    -o "${out_file}"
    -w "%{http_code}"
    -X "${method}"
  )

  if [[ "${include_key}" == "true" ]]; then
    args+=(-H "x-api-key: ${API_KEY}")
  fi

  if [[ -n "${body}" ]]; then
    args+=(-H "Content-Type: application/json" --data "${body}")
  fi

  curl "${args[@]}" "${url}"
}

assert_status() {
  local label="$1"
  local actual="$2"
  local expected="$3"
  if [[ "${actual}" != "${expected}" ]]; then
    echo "FAIL [${label}]: expected HTTP ${expected}, got ${actual}" >&2
    cat "${TMP_DIR}/response.json" >&2 || true
    echo >&2
    exit 1
  fi
  echo "PASS [${label}]: HTTP ${actual}"
}

json_get() {
  local expr="$1"
  node -e "
    const fs = require('node:fs');
    const data = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
    const value = (${expr})(data);
    if (value === undefined || value === null) process.exit(1);
    process.stdout.write(String(value));
  " "${TMP_DIR}/response.json"
}

echo "Running Book Library API smoke tests against ${BASE_URL}..."

# 1. Missing API key -> 403
status="$(request GET "${BASE_URL}/books" "" "false")"
assert_status "GET /books without x-api-key" "${status}" "403"

# 2. Invalid book (empty title) -> 400
status="$(request POST "${BASE_URL}/books" '{"title":"","author":"Smoke Author"}')"
assert_status "POST /books with empty title" "${status}" "400"

# 3. Non-existent bookId -> 404
status="$(request GET "${BASE_URL}/books/non-existent-book-id-99999")"
assert_status "GET /books/{missing}" "${status}" "404"

# 4. Create book -> 201
status="$(request POST "${BASE_URL}/books" '{"title":"Smoke Test Book","author":"Flowlee Intern","notes":"Initial note"}')"
assert_status "POST /books" "${status}" "201"
CREATED_BOOK_ID="$(json_get 'd => d.book?.bookId')"
echo "  Created bookId: ${CREATED_BOOK_ID}"

# 5. List books -> 200 (contains created book)
status="$(request GET "${BASE_URL}/books")"
assert_status "GET /books" "${status}" "200"
found="$(node -e "
  const fs = require('node:fs');
  const data = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
  const exists = Array.isArray(data.books) && data.books.some(b => b.bookId === process.argv[2]);
  process.stdout.write(exists ? 'true' : 'false');
" "${TMP_DIR}/response.json" "${CREATED_BOOK_ID}")"
if [[ "${found}" != "true" ]]; then
  echo "FAIL [GET /books]: created bookId not found in list" >&2
  exit 1
fi

# 6. Get single book -> 200
status="$(request GET "${BASE_URL}/books/${CREATED_BOOK_ID}")"
assert_status "GET /books/{bookId}" "${status}" "200"

# 7. Update book -> 200
status="$(request PUT "${BASE_URL}/books/${CREATED_BOOK_ID}" '{"status":"reading","notes":"Updated during smoke test"}')"
assert_status "PUT /books/{bookId}" "${status}" "200"
updated_status="$(json_get 'd => d.book?.status')"
if [[ "${updated_status}" != "reading" ]]; then
  echo "FAIL [PUT /books/{bookId}]: expected status 'reading', got '${updated_status}'" >&2
  exit 1
fi

# 8. Request cover upload URL -> 200, then upload 1x1 PNG to S3 -> 200
PNG_FILE="${TMP_DIR}/smoke.png"
node -e "
  const fs = require('node:fs');
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082', 'hex');
  fs.writeFileSync(process.argv[1], png);
" "${PNG_FILE}"
PNG_SIZE="$(wc -c < "${PNG_FILE}" | tr -d ' ')"

status="$(request POST "${BASE_URL}/books/${CREATED_BOOK_ID}/cover" "{\"contentType\":\"image/png\",\"fileName\":\"smoke.png\",\"contentLength\":${PNG_SIZE}}")"
assert_status "POST /books/{bookId}/cover" "${status}" "200"
UPLOAD_URL="$(json_get 'd => d.uploadUrl')"

upload_status="$(curl -sS -o /dev/null -w "%{http_code}" -X PUT -H "Content-Type: image/png" --data-binary "@${PNG_FILE}" "${UPLOAD_URL}")"
assert_status "PUT presigned S3 uploadUrl" "${upload_status}" "200"

# 9. Get cover view URL -> 200, and fetch image -> 200
status="$(request GET "${BASE_URL}/books/${CREATED_BOOK_ID}/cover")"
assert_status "GET /books/{bookId}/cover" "${status}" "200"
VIEW_URL="$(json_get 'd => d.viewUrl')"

view_status="$(curl -sS -o /dev/null -w "%{http_code}" "${VIEW_URL}")"
assert_status "GET presigned S3 viewUrl" "${view_status}" "200"

# 10. Delete book (and cover) -> 204
status="$(request DELETE "${BASE_URL}/books/${CREATED_BOOK_ID}")"
assert_status "DELETE /books/{bookId}" "${status}" "204"
deleted_id="${CREATED_BOOK_ID}"
CREATED_BOOK_ID=""

# 11. Confirm deleted book -> 404
status="$(request GET "${BASE_URL}/books/${deleted_id}")"
assert_status "GET /books/{deleted}" "${status}" "404"

echo "All smoke tests passed!"
