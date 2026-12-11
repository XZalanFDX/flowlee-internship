import {
  BOOK_API_ROUTES,
  type ApiErrorResponse,
  type Book,
  type BookResponse,
  type ChatRequest,
  type ChatResponse,
  type CoverUploadLinkResponse,
  type CoverUploadRequest,
  type CoverViewLinkResponse,
  type CreateBookInput,
  type FieldError,
  type ListBooksQuery,
  type ListBooksResponse,
  type UpdateBookInput,
} from '@book-library/shared';
import { appConfig } from '../config_zalan';

export class BookApiError extends Error {
  readonly statusCode: number;
  readonly errors?: string[];
  readonly fieldErrors?: FieldError[];
  readonly retryAfterSeconds?: number;

  constructor(params: {
    statusCode: number;
    message: string;
    errors?: string[];
    fieldErrors?: FieldError[];
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.name = 'BookApiError';
    this.statusCode = params.statusCode;
    this.errors = params.errors;
    this.fieldErrors = params.fieldErrors;
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

function resolveApiUrl(path: string): string {
  if (appConfig.useMock || !appConfig.apiBaseUrl) {
    return path;
  }
  const base = appConfig.apiBaseUrl.replace(/\/+$/, '');
  return `${base}${path}`;
}

function buildRequestHeaders(hasBody: boolean): HeadersInit {
  const headers: Record<string, string> = {};
  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (appConfig.apiKey) {
    headers['x-api-key'] = appConfig.apiKey;
  }
  return headers;
}

async function parseApiError(response: Response): Promise<BookApiError> {
  let payload: Partial<ApiErrorResponse> & { retryAfterSeconds?: number } | null = null;
  try {
    payload = (await response.json()) as Partial<ApiErrorResponse> & {
      retryAfterSeconds?: number;
    };
  } catch {
    payload = null;
  }

  const statusCode =
    typeof payload?.statusCode === 'number' ? payload.statusCode : response.status;
  const message =
    typeof payload?.message === 'string' && payload.message.trim() !== ''
      ? payload.message
      : response.statusText || `Request failed with status ${response.status}`;

  return new BookApiError({
    statusCode,
    message,
    errors: Array.isArray(payload?.errors) ? payload.errors : undefined,
    fieldErrors: Array.isArray(payload?.fieldErrors)
      ? payload.fieldErrors
      : undefined,
    retryAfterSeconds:
      typeof payload?.retryAfterSeconds === 'number'
        ? payload.retryAfterSeconds
        : undefined,
  });
}

async function requestJson<TResponse>(
  path: string,
  options: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
  }
): Promise<TResponse> {
  const hasBody = options.body !== undefined;
  let response: Response;

  try {
    response = await fetch(resolveApiUrl(path), {
      method: options.method,
      headers: buildRequestHeaders(hasBody),
      body: hasBody ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? `Network error: ${error.message}`
        : 'Network error: unable to reach the backend';
    throw new BookApiError({
      statusCode: 0,
      message,
      errors: [message],
    });
  }

  if (!response.ok) {
    throw await parseApiError(response);
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  return (await response.json()) as TResponse;
}

function normalizeBookResponse(data: BookResponse | Book): BookResponse {
  return 'book' in data ? data : { book: data };
}

export async function listBooks(
  query?: ListBooksQuery
): Promise<ListBooksResponse> {
  const params = new URLSearchParams();
  if (query?.status) {
    params.set('status', query.status);
  }
  if (query?.q?.trim()) {
    params.set('q', query.q.trim());
  }
  const qs = params.toString();
  const path = `${BOOK_API_ROUTES.listBooks.path()}${qs ? `?${qs}` : ''}`;
  const data = await requestJson<ListBooksResponse | Book[]>(path, {
    method: BOOK_API_ROUTES.listBooks.method,
  });
  return Array.isArray(data) ? { books: data } : data;
}

export async function getBook(bookId: string): Promise<BookResponse> {
  const data = await requestJson<BookResponse | Book>(
    BOOK_API_ROUTES.getBook.path(bookId),
    {
      method: BOOK_API_ROUTES.getBook.method,
    }
  );
  return normalizeBookResponse(data);
}

export async function createBook(
  input: CreateBookInput
): Promise<BookResponse> {
  const data = await requestJson<BookResponse | Book>(
    BOOK_API_ROUTES.createBook.path(),
    {
      method: BOOK_API_ROUTES.createBook.method,
      body: input,
    }
  );
  return normalizeBookResponse(data);
}

export async function updateBook(
  bookId: string,
  input: UpdateBookInput
): Promise<BookResponse> {
  const data = await requestJson<BookResponse | Book>(
    BOOK_API_ROUTES.updateBook.path(bookId),
    {
      method: BOOK_API_ROUTES.updateBook.method,
      body: input,
    }
  );
  return normalizeBookResponse(data);
}

export async function deleteBook(bookId: string): Promise<void> {
  return requestJson<void>(BOOK_API_ROUTES.deleteBook.path(bookId), {
    method: BOOK_API_ROUTES.deleteBook.method,
  });
}

export async function requestCoverUpload(
  bookId: string,
  payload: CoverUploadRequest = {}
): Promise<CoverUploadLinkResponse> {
  return requestJson<CoverUploadLinkResponse>(
    BOOK_API_ROUTES.requestCoverUpload.path(bookId),
    {
      method: BOOK_API_ROUTES.requestCoverUpload.method,
      body: payload,
    }
  );
}

export async function getCoverViewUrl(
  bookId: string
): Promise<CoverViewLinkResponse> {
  const data = await requestJson<
    CoverViewLinkResponse | { url: string; expiresInSeconds?: number }
  >(BOOK_API_ROUTES.getCoverView.path(bookId), {
    method: BOOK_API_ROUTES.getCoverView.method,
  });
  if ('viewUrl' in data) {
    return data;
  }
  return {
    viewUrl: data.url,
    expiresInSeconds: data.expiresInSeconds ?? 300,
  };
}

export async function uploadCoverToUrl(
  uploadUrl: string,
  file: Blob
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
      },
      body: file,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? `Network error during cover upload: ${error.message}`
        : 'Network error during cover upload';
    throw new BookApiError({
      statusCode: 0,
      message,
      errors: [message],
    });
  }

  if (!response.ok) {
    throw await parseApiError(response);
  }
}

export async function sendChatMessage(
  input: ChatRequest
): Promise<ChatResponse> {
  return requestJson<ChatResponse>(BOOK_API_ROUTES.chat.path(), {
    method: BOOK_API_ROUTES.chat.method,
    body: input,
  });
}
