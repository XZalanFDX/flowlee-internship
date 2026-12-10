import { randomUUID } from 'node:crypto';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import {
  BOOK_LIMITS,
  BOOK_STATUSES,
  validateBook,
  validateCoverUploadRequest,
  type AllowedCoverContentType,
  type Book,
  type BookResponse,
  type BookStatus,
  type CoverUploadLinkResponse,
  type CoverViewLinkResponse,
  type ListBooksResponse,
} from '@book-library/shared';
import {
  ApiHttpError,
  assertOnlyAllowedQueryParams,
  jsonResponse,
  noContentResponse,
  parseJsonBody,
} from '../http';
import {
  PRESIGNED_URL_TTL_SECONDS,
  coverObjectExists,
  createCoverUploadUrl,
  createCoverViewUrl,
  deleteBookItem,
  deleteCoverObject,
  getBookItem,
  putBookItem,
  scanBookItems,
} from '../storage';

const COVER_CONTENT_TYPE_EXTENSIONS: Readonly<
  Record<AllowedCoverContentType, string>
> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const LIST_BOOKS_ALLOWED_QUERY_PARAMS = new Set(['status', 'q']);
const NO_QUERY_PARAMS = new Set<string>();

function isBookStatus(value: string): value is BookStatus {
  return (BOOK_STATUSES as readonly string[]).includes(value);
}

export async function handleCreateBook(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  assertOnlyAllowedQueryParams(event.queryStringParameters, NO_QUERY_PARAMS);

  const payload = parseJsonBody(event.body, event.isBase64Encoded);
  const validation = validateBook(payload);

  if (!validation.isValid) {
    throw new ApiHttpError(400, 'Validation failed', {
      errors: validation.errors,
      fieldErrors: validation.fieldErrors,
    });
  }

  const data = payload as Record<string, unknown>;
  const now = new Date().toISOString();

  const book: Book = {
    bookId: randomUUID(),
    title: (data.title as string).trim(),
    author: (data.author as string).trim(),
    status:
      (data.status as BookStatus | undefined) ?? BOOK_LIMITS.defaultStatus,
    notes:
      typeof data.notes === 'string' && data.notes.trim() !== ''
        ? data.notes.trim()
        : undefined,
    coverKey:
      typeof data.coverKey === 'string' && data.coverKey.trim() !== ''
        ? data.coverKey.trim()
        : undefined,
    createdAt: now,
    updatedAt: now,
  };

  await putBookItem(book);

  const response: BookResponse = { book };
  return jsonResponse(201, response);
}

export async function handleListBooks(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  assertOnlyAllowedQueryParams(
    event.queryStringParameters,
    LIST_BOOKS_ALLOWED_QUERY_PARAMS
  );

  const statusParam = event.queryStringParameters?.status?.trim() ?? '';
  const queryParam = event.queryStringParameters?.q?.trim().toLowerCase() ?? '';

  if (statusParam && !isBookStatus(statusParam)) {
    const message = `status must be one of: ${BOOK_STATUSES.join(', ')}`;
    throw new ApiHttpError(400, 'Invalid status filter', {
      errors: [message],
      fieldErrors: [{ field: 'status', message }],
    });
  }

  let books = await scanBookItems();

  if (statusParam) {
    books = books.filter((book) => book.status === statusParam);
  }

  if (queryParam) {
    books = books.filter(
      (book) =>
        book.title.toLowerCase().includes(queryParam) ||
        book.author.toLowerCase().includes(queryParam) ||
        (book.notes?.toLowerCase().includes(queryParam) ?? false)
    );
  }

  books.sort((a, b) => a.title.localeCompare(b.title));

  const response: ListBooksResponse = { books };
  return jsonResponse(200, response);
}

export async function handleGetBook(
  bookId: string,
  event?: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  assertOnlyAllowedQueryParams(event?.queryStringParameters, NO_QUERY_PARAMS);

  const book = await getBookItem(bookId);
  if (!book) {
    throw new ApiHttpError(404, `Book "${bookId}" not found`);
  }

  const response: BookResponse = { book };
  return jsonResponse(200, response);
}

export async function handleUpdateBook(
  bookId: string,
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  assertOnlyAllowedQueryParams(event.queryStringParameters, NO_QUERY_PARAMS);

  const existing = await getBookItem(bookId);
  if (!existing) {
    throw new ApiHttpError(404, `Book "${bookId}" not found`);
  }

  const payload = parseJsonBody(event.body, event.isBase64Encoded);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiHttpError(400, 'Validation failed', {
      errors: ['book data must be an object'],
      fieldErrors: [{ field: 'book', message: 'book data must be an object' }],
    });
  }

  const data = payload as Record<string, unknown>;
  const candidate = {
    ...data,
    title: 'title' in data ? data.title : existing.title,
    author: 'author' in data ? data.author : existing.author,
    status: 'status' in data ? data.status : existing.status,
    notes: 'notes' in data ? data.notes : existing.notes,
    coverKey: 'coverKey' in data ? data.coverKey : existing.coverKey,
  };

  const validation = validateBook(candidate);
  if (!validation.isValid) {
    throw new ApiHttpError(400, 'Validation failed', {
      errors: validation.errors,
      fieldErrors: validation.fieldErrors,
    });
  }

  const updatedBook: Book = {
    ...existing,
    title: (candidate.title as string).trim(),
    author: (candidate.author as string).trim(),
    status: (candidate.status as BookStatus | undefined) ?? existing.status,
    notes:
      typeof candidate.notes === 'string' && candidate.notes.trim() !== ''
        ? candidate.notes.trim()
        : undefined,
    coverKey:
      typeof candidate.coverKey === 'string' && candidate.coverKey.trim() !== ''
        ? candidate.coverKey.trim()
        : undefined,
    updatedAt: new Date().toISOString(),
  };

  await putBookItem(updatedBook);

  const response: BookResponse = { book: updatedBook };
  return jsonResponse(200, response);
}

export async function handleDeleteBook(
  bookId: string,
  event?: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  assertOnlyAllowedQueryParams(event?.queryStringParameters, NO_QUERY_PARAMS);

  const existing = await getBookItem(bookId);
  if (!existing) {
    throw new ApiHttpError(404, `Book "${bookId}" not found`);
  }

  if (existing.coverKey) {
    await deleteCoverObject(existing.coverKey);
  }

  await deleteBookItem(bookId);
  return noContentResponse();
}

export async function handleRequestCoverUpload(
  bookId: string,
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  assertOnlyAllowedQueryParams(event.queryStringParameters, NO_QUERY_PARAMS);

  const existing = await getBookItem(bookId);
  if (!existing) {
    throw new ApiHttpError(404, `Book "${bookId}" not found`);
  }

  const payload = parseJsonBody(event.body, event.isBase64Encoded, true);
  const coverValidation = validateCoverUploadRequest(payload);

  if (!coverValidation.isValid) {
    throw new ApiHttpError(400, 'Invalid cover upload request', {
      errors: coverValidation.errors,
      fieldErrors: coverValidation.fieldErrors,
    });
  }

  const data = payload as {
    contentType?: AllowedCoverContentType;
    fileName?: string;
    contentLength?: number;
  };
  const contentType: AllowedCoverContentType = data.contentType ?? 'image/jpeg';
  const extension = COVER_CONTENT_TYPE_EXTENSIONS[contentType];
  const coverKey = `covers/${bookId}/${randomUUID()}.${extension}`;

  if (existing.coverKey && existing.coverKey !== coverKey) {
    await deleteCoverObject(existing.coverKey);
  }

  const uploadUrl = await createCoverUploadUrl({
    coverKey,
    contentType,
    contentLength: data.contentLength,
    expiresInSeconds: PRESIGNED_URL_TTL_SECONDS,
  });

  const updatedBook: Book = {
    ...existing,
    coverKey,
    updatedAt: new Date().toISOString(),
  };
  await putBookItem(updatedBook);

  const response: CoverUploadLinkResponse = {
    uploadUrl,
    coverKey,
    expiresInSeconds: PRESIGNED_URL_TTL_SECONDS,
  };
  return jsonResponse(200, response);
}

export async function handleGetCoverView(
  bookId: string,
  event?: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  assertOnlyAllowedQueryParams(event?.queryStringParameters, NO_QUERY_PARAMS);

  const existing = await getBookItem(bookId);
  if (!existing) {
    throw new ApiHttpError(404, `Book "${bookId}" not found`);
  }

  if (!existing.coverKey) {
    throw new ApiHttpError(404, `Cover for book "${bookId}" not found`);
  }

  const existsInS3 = await coverObjectExists(existing.coverKey);
  if (!existsInS3) {
    throw new ApiHttpError(404, `Cover for book "${bookId}" not found`);
  }

  const viewUrl = await createCoverViewUrl({
    coverKey: existing.coverKey,
    expiresInSeconds: PRESIGNED_URL_TTL_SECONDS,
  });

  const response: CoverViewLinkResponse = {
    viewUrl,
    expiresInSeconds: PRESIGNED_URL_TTL_SECONDS,
  };
  return jsonResponse(200, response);
}
