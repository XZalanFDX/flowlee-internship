import { delay, http, HttpResponse, type JsonBodyType } from 'msw';
import {
  BOOK_LIMITS,
  BOOK_STATUSES,
  validateBook,
  validateChatRequest,
  validateCoverUploadRequest,
  type ApiErrorStatus,
  type BadRequestErrorResponse,
  type Book,
  type BookResponse,
  type BookStatus,
  type ChatResponse,
  type CoverUploadLinkResponse,
  type CoverViewLinkResponse,
  type ListBooksResponse,
  type NotFoundErrorResponse,
} from '@book-library/shared';
import { appConfig } from '../config_zalan';
import { createInitialMockBooks, createInitialMockCovers } from './data_zalan';

type MockForcedErrorStatus = ApiErrorStatus | 500;

let booksStore: Book[] = createInitialMockBooks();
let coverStore: Map<string, string> = createInitialMockCovers();
let forceErrorEnabled = appConfig.mockForceError;
let forceErrorStatus: MockForcedErrorStatus = 500;

export function setMockForceError(
  enabled: boolean,
  status: MockForcedErrorStatus = 500
): void {
  forceErrorEnabled = enabled;
  forceErrorStatus = status;
}

export function isMockForceErrorEnabled(): boolean {
  return forceErrorEnabled;
}

export function resetMockStore(): void {
  booksStore = createInitialMockBooks();
  coverStore = createInitialMockCovers();
  forceErrorEnabled = appConfig.mockForceError;
  forceErrorStatus = 500;
}

function buildRoutePattern(path: string): string {
  if (appConfig.useMock || !appConfig.apiBaseUrl) {
    return path;
  }
  const base = appConfig.apiBaseUrl.replace(/\/+$/, '');
  return `${base}${path}`;
}

async function waitMockDelay(): Promise<void> {
  const ms = 300 + Math.floor(Math.random() * 501);
  await delay(ms);
}

function createForcedErrorResponse(): HttpResponse<JsonBodyType> {
  return HttpResponse.json(
    {
      statusCode: forceErrorStatus,
      message: 'Simulated mock API error (force error mode enabled)',
    },
    { status: forceErrorStatus }
  );
}

function notFoundResponse(message: string): HttpResponse<NotFoundErrorResponse> {
  const body: NotFoundErrorResponse = {
    statusCode: 404,
    message,
  };
  return HttpResponse.json(body, { status: 404 });
}

function badRequestResponse(
  message: string,
  errors?: string[],
  fieldErrors?: BadRequestErrorResponse['fieldErrors']
): HttpResponse<BadRequestErrorResponse> {
  const body: BadRequestErrorResponse = {
    statusCode: 400,
    message,
    errors,
    fieldErrors,
  };
  return HttpResponse.json(body, { status: 400 });
}

function isBookStatus(value: string): value is BookStatus {
  return (BOOK_STATUSES as readonly string[]).includes(value);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export const handlers = [
  http.post(buildRoutePattern('/books'), async ({ request }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return badRequestResponse('Invalid JSON body', ['request body must be valid JSON']);
    }

    const validation = validateBook(payload);
    if (!validation.isValid) {
      return badRequestResponse(
        'Validation failed',
        validation.errors,
        validation.fieldErrors
      );
    }

    const data = payload as Record<string, unknown>;
    const now = new Date().toISOString();
    const newBook: Book = {
      bookId: crypto.randomUUID(),
      title: (data.title as string).trim(),
      author: (data.author as string).trim(),
      status: (data.status as BookStatus | undefined) ?? BOOK_LIMITS.defaultStatus,
      notes: typeof data.notes === 'string' && data.notes.trim() !== '' ? data.notes.trim() : undefined,
      coverKey: typeof data.coverKey === 'string' && data.coverKey.trim() !== '' ? data.coverKey.trim() : undefined,
      createdAt: now,
      updatedAt: now,
    };

    booksStore.push(newBook);
    const body: BookResponse = { book: newBook };
    return HttpResponse.json(body, { status: 201 });
  }),

  http.get(buildRoutePattern('/books'), async ({ request }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    const url = new URL(request.url);
    const statusParam = url.searchParams.get('status')?.trim() ?? '';
    const queryParam = url.searchParams.get('q')?.trim().toLowerCase() ?? '';

    if (statusParam && !isBookStatus(statusParam)) {
      return badRequestResponse('Invalid status filter', [
        `status must be one of: ${BOOK_STATUSES.join(', ')}`,
      ]);
    }

    let result = [...booksStore];

    if (statusParam) {
      result = result.filter((book) => book.status === statusParam);
    }

    if (queryParam) {
      result = result.filter(
        (book) =>
          book.title.toLowerCase().includes(queryParam) ||
          book.author.toLowerCase().includes(queryParam) ||
          (book.notes?.toLowerCase().includes(queryParam) ?? false)
      );
    }

    result.sort((a, b) => a.title.localeCompare(b.title));

    const body: ListBooksResponse = { books: result };
    return HttpResponse.json(body, { status: 200 });
  }),

  http.get(buildRoutePattern('/books/:bookId'), async ({ params }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    const bookId = String(params.bookId);
    const book = booksStore.find((item) => item.bookId === bookId);
    if (!book) {
      return notFoundResponse(`Book "${bookId}" not found`);
    }

    const body: BookResponse = { book };
    return HttpResponse.json(body, { status: 200 });
  }),

  http.put(buildRoutePattern('/books/:bookId'), async ({ params, request }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    const bookId = String(params.bookId);
    const index = booksStore.findIndex((item) => item.bookId === bookId);
    if (index === -1) {
      return notFoundResponse(`Book "${bookId}" not found`);
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return badRequestResponse('Invalid JSON body', ['request body must be valid JSON']);
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return badRequestResponse('Validation failed', ['book data must be an object']);
    }

    const existing = booksStore[index];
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
      return badRequestResponse(
        'Validation failed',
        validation.errors,
        validation.fieldErrors
      );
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

    booksStore[index] = updatedBook;
    const body: BookResponse = { book: updatedBook };
    return HttpResponse.json(body, { status: 200 });
  }),

  http.delete(buildRoutePattern('/books/:bookId'), async ({ params }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    const bookId = String(params.bookId);
    const index = booksStore.findIndex((item) => item.bookId === bookId);
    if (index === -1) {
      return notFoundResponse(`Book "${bookId}" not found`);
    }

    const [removed] = booksStore.splice(index, 1);
    if (removed.coverKey) {
      coverStore.delete(removed.coverKey);
    }

    return new HttpResponse(null, { status: 204 });
  }),

  http.post(buildRoutePattern('/books/:bookId/cover'), async ({ params, request }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    const bookId = String(params.bookId);
    const book = booksStore.find((item) => item.bookId === bookId);
    if (!book) {
      return notFoundResponse(`Book "${bookId}" not found`);
    }

    const rawText = await request.text();
    if (rawText.trim() !== '') {
      let payload: unknown;
      try {
        payload = JSON.parse(rawText);
      } catch {
        return badRequestResponse('Invalid JSON body', ['request body must be valid JSON']);
      }
      const coverValidation = validateCoverUploadRequest(payload);
      if (!coverValidation.isValid) {
        return badRequestResponse(
          'Invalid cover upload request',
          coverValidation.errors,
          coverValidation.fieldErrors
        );
      }
    }

    const fileId = crypto.randomUUID();
    const coverKey = `covers/${bookId}/${fileId}`;
    const uploadUrl = buildRoutePattern(`/mock-covers/upload/${encodeURIComponent(bookId)}/${encodeURIComponent(fileId)}`);

    const body: CoverUploadLinkResponse = {
      uploadUrl,
      coverKey,
      expiresInSeconds: BOOK_LIMITS.coverLinkExpiresInSeconds,
    };
    return HttpResponse.json(body, { status: 200 });
  }),

  http.put(buildRoutePattern('/mock-covers/upload/:bookId/:fileId'), async ({ params, request }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    const bookId = decodeURIComponent(String(params.bookId));
    const fileId = decodeURIComponent(String(params.fileId));
    const book = booksStore.find((item) => item.bookId === bookId);
    if (!book) {
      return notFoundResponse(`Book "${bookId}" not found`);
    }

    const contentType = request.headers.get('content-type') || 'image/png';
    const buffer = await request.arrayBuffer();
    const dataUrl =
      buffer.byteLength > 0
        ? `data:${contentType};base64,${arrayBufferToBase64(buffer)}`
        : 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="160"><rect width="100%" height="100%" fill="%23e2e8f0"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%23475569" font-size="14">Cover</text></svg>';

    if (book.coverKey) {
      coverStore.delete(book.coverKey);
    }

    const coverKey = `covers/${bookId}/${fileId}`;
    coverStore.set(coverKey, dataUrl);
    book.coverKey = coverKey;
    book.updatedAt = new Date().toISOString();

    return new HttpResponse(null, { status: 200 });
  }),

  http.get(buildRoutePattern('/books/:bookId/cover'), async ({ params }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    const bookId = String(params.bookId);
    const book = booksStore.find((item) => item.bookId === bookId);
    if (!book) {
      return notFoundResponse(`Book "${bookId}" not found`);
    }

    const viewUrl = book.coverKey ? coverStore.get(book.coverKey) : undefined;
    if (!viewUrl) {
      return notFoundResponse(`Cover for book "${bookId}" not found`);
    }

    const body: CoverViewLinkResponse = {
      viewUrl,
      expiresInSeconds: 300,
    };
    return HttpResponse.json(body, { status: 200 });
  }),

  http.post(buildRoutePattern('/chat'), async ({ request }) => {
    await waitMockDelay();
    if (forceErrorEnabled) {
      return createForcedErrorResponse();
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return badRequestResponse('Invalid JSON body', ['request body must be valid JSON']);
    }

    const validation = validateChatRequest(payload);
    if (!validation.isValid) {
      return badRequestResponse(
        'Validation failed',
        validation.errors,
        validation.fieldErrors
      );
    }

    const { message, conversationId } = payload as {
      message: string;
      conversationId?: string;
    };
    const normalized = message.toLowerCase();
    const resolvedConversationId = conversationId ?? crypto.randomUUID();

    let answer =
      'I can help you manage your book library—try asking me to list your books, add a new book, or check what you are reading.';

    if (normalized.includes('list') || normalized.includes('reading')) {
      const reading = booksStore.filter((b) => b.status === 'reading');
      answer =
        reading.length > 0
          ? `You are currently reading: ${reading.map((b) => `"${b.title}" by ${b.author}`).join(', ')}.`
          : 'You have no books marked as "reading" right now.';
    } else if (normalized.includes('add')) {
      const now = new Date().toISOString();
      const mockBook: Book = {
        bookId: crypto.randomUUID(),
        title: 'The Pragmatic Programmer',
        author: 'David Thomas & Andrew Hunt',
        status: 'to_read',
        notes: 'Added via mock assistant',
        createdAt: now,
        updatedAt: now,
      };
      booksStore.push(mockBook);
      answer = `Added "${mockBook.title}" by ${mockBook.author} to your library (status: to_read).`;
    } else if (normalized.includes('hello') || normalized.includes('hi')) {
      answer = `Hello! You currently have ${booksStore.length} books in your library. How can I help?`;
    }

    const body: ChatResponse = {
      answer,
      conversationId: resolvedConversationId,
    };
    return HttpResponse.json(body, { status: 200 });
  }),
];
