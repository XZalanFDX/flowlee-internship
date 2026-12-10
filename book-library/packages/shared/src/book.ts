export const BOOK_STATUSES = ['to_read', 'reading', 'finished'] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

export const ALLOWED_COVER_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type AllowedCoverContentType =
  (typeof ALLOWED_COVER_CONTENT_TYPES)[number];

export const BOOK_LIMITS = {
  titleMin: 1,
  titleMax: 200,
  authorMin: 1,
  authorMax: 200,
  notesMax: 2000,
  maxCoverBytes: 2 * 1024 * 1024,
  coverLinkExpiresInSeconds: 300,
  defaultStatus: 'to_read' as BookStatus,
} as const;

export interface Book {
  bookId: string;
  title: string;
  author: string;
  status: BookStatus;
  notes?: string;
  coverKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBookInput {
  title: string;
  author: string;
  status?: BookStatus;
  notes?: string;
  coverKey?: string;
}

export interface UpdateBookInput {
  title?: string;
  author?: string;
  status?: BookStatus;
  notes?: string;
  coverKey?: string;
}
