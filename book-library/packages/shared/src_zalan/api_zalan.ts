import type { Book, BookStatus, CreateBookInput, UpdateBookInput } from './book_zalan';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export const BOOK_API_ROUTES = {
  createBook: {
    method: 'POST' as const,
    template: '/books',
    path: () => '/books',
  },
  listBooks: {
    method: 'GET' as const,
    template: '/books',
    path: () => '/books',
  },
  getBook: {
    method: 'GET' as const,
    template: '/books/{bookId}',
    path: (bookId: string) => `/books/${encodeURIComponent(bookId)}`,
  },
  updateBook: {
    method: 'PUT' as const,
    template: '/books/{bookId}',
    path: (bookId: string) => `/books/${encodeURIComponent(bookId)}`,
  },
  deleteBook: {
    method: 'DELETE' as const,
    template: '/books/{bookId}',
    path: (bookId: string) => `/books/${encodeURIComponent(bookId)}`,
  },
  requestCoverUpload: {
    method: 'POST' as const,
    template: '/books/{bookId}/cover',
    path: (bookId: string) => `/books/${encodeURIComponent(bookId)}/cover`,
  },
  getCoverView: {
    method: 'GET' as const,
    template: '/books/{bookId}/cover',
    path: (bookId: string) => `/books/${encodeURIComponent(bookId)}/cover`,
  },
  chat: {
    method: 'POST' as const,
    template: '/chat',
    path: () => '/chat',
  },
} as const;

export type BookApiEndpointKey = keyof typeof BOOK_API_ROUTES;

export type ApiErrorStatus = 400 | 403 | 404 | 429 | 500;

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiErrorBase<TStatus extends ApiErrorStatus = ApiErrorStatus> {
  statusCode: TStatus;
  message: string;
  errors?: string[];
  fieldErrors?: FieldError[];
}

export type BadRequestErrorResponse = ApiErrorBase<400>;
export type ForbiddenErrorResponse = ApiErrorBase<403>;
export type NotFoundErrorResponse = ApiErrorBase<404>;

export interface RateLimitErrorResponse extends ApiErrorBase<429> {
  retryAfterSeconds?: number;
}

export type InternalServerErrorResponse = ApiErrorBase<500>;

export type ApiErrorResponse =
  | BadRequestErrorResponse
  | ForbiddenErrorResponse
  | NotFoundErrorResponse
  | RateLimitErrorResponse
  | InternalServerErrorResponse;

export interface ListBooksQuery {
  status?: BookStatus;
  q?: string;
}

export interface ListBooksResponse {
  books: Book[];
}

export interface BookResponse {
  book: Book;
}

export type CreateBookRequest = CreateBookInput;
export type CreateBookResponse = BookResponse;

export type GetBookResponse = BookResponse;

export type UpdateBookRequest = UpdateBookInput;
export type UpdateBookResponse = BookResponse;

export interface DeleteBookResponse {
  deleted: boolean;
  bookId: string;
}

export interface CoverUploadRequest {
  contentType?: string;
  fileName?: string;
  contentLength?: number;
  size?: number;
}

export interface CoverUploadLinkResponse {
  uploadUrl: string;
  coverKey: string;
  expiresInSeconds: number;
}

export interface CoverViewLinkResponse {
  viewUrl: string;
  expiresInSeconds: number;
}
