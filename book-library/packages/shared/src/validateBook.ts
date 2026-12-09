import { BOOK_LIMITS, BOOK_STATUSES, type BookStatus } from './book';
import type { FieldError } from './api';

export interface BookValidationResult {
  isValid: boolean;
  errors: string[];
  fieldErrors: FieldError[];
}

function isBookStatus(value: unknown): value is BookStatus {
  return (
    typeof value === 'string' &&
    (BOOK_STATUSES as readonly string[]).includes(value)
  );
}

export function validateBook(input: unknown): BookValidationResult {
  const errors: string[] = [];
  const fieldErrors: FieldError[] = [];

  const addError = (field: string, message: string) => {
    errors.push(message);
    fieldErrors.push({ field, message });
  };

  if (!input || typeof input !== 'object') {
    addError('book', 'book data must be an object');
    return { isValid: false, errors, fieldErrors };
  }

  const data = input as Record<string, unknown>;

  if (typeof data.title !== 'string' || data.title.trim().length < BOOK_LIMITS.titleMin) {
    addError('title', 'title is required');
  } else if (data.title.length > BOOK_LIMITS.titleMax) {
    addError(
      'title',
      `title must be between ${BOOK_LIMITS.titleMin} and ${BOOK_LIMITS.titleMax} characters`
    );
  }

  if (
    typeof data.author !== 'string' ||
    data.author.trim().length < BOOK_LIMITS.authorMin
  ) {
    addError('author', 'author is required');
  } else if (data.author.length > BOOK_LIMITS.authorMax) {
    addError(
      'author',
      `author must be between ${BOOK_LIMITS.authorMin} and ${BOOK_LIMITS.authorMax} characters`
    );
  }

  if (data.status !== undefined && !isBookStatus(data.status)) {
    addError(
      'status',
      `status must be one of: ${BOOK_STATUSES.join(', ')}`
    );
  }

  if (data.notes !== undefined && data.notes !== null) {
    if (typeof data.notes !== 'string') {
      addError('notes', 'notes must be a string');
    } else if (data.notes.length > BOOK_LIMITS.notesMax) {
      addError('notes', `notes must be at most ${BOOK_LIMITS.notesMax} characters`);
    }
  }

  if (
    data.coverKey !== undefined &&
    data.coverKey !== null &&
    typeof data.coverKey !== 'string'
  ) {
    addError('coverKey', 'coverKey must be a string');
  }

  return {
    isValid: errors.length === 0,
    errors,
    fieldErrors,
  };
}
