import {
  ALLOWED_COVER_CONTENT_TYPES,
  BOOK_LIMITS,
  BOOK_STATUSES,
  type AllowedCoverContentType,
  type BookStatus,
} from './book_zalan';
import type { FieldError } from './api_zalan';

export interface BookValidationResult {
  isValid: boolean;
  errors: string[];
  fieldErrors: FieldError[];
}

const ALLOWED_BOOK_INPUT_FIELDS = new Set([
  'title',
  'author',
  'status',
  'notes',
  'coverKey',
]);

const ALLOWED_COVER_UPLOAD_FIELDS = new Set([
  'contentType',
  'fileName',
  'contentLength',
  'size',
]);

function isBookStatus(value: unknown): value is BookStatus {
  return (
    typeof value === 'string' &&
    (BOOK_STATUSES as readonly string[]).includes(value)
  );
}

export function isAllowedCoverContentType(
  value: unknown
): value is AllowedCoverContentType {
  return (
    typeof value === 'string' &&
    (ALLOWED_COVER_CONTENT_TYPES as readonly string[]).includes(value)
  );
}

export function validateBook(input: unknown): BookValidationResult {
  const errors: string[] = [];
  const fieldErrors: FieldError[] = [];

  const addError = (field: string, message: string) => {
    errors.push(message);
    fieldErrors.push({ field, message });
  };

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    addError('book', 'book data must be an object');
    return { isValid: false, errors, fieldErrors };
  }

  const data = input as Record<string, unknown>;

  for (const key of Object.keys(data)) {
    if (!ALLOWED_BOOK_INPUT_FIELDS.has(key)) {
      addError(key, `unknown field "${key}" is not allowed`);
    }
  }

  if (
    typeof data.title !== 'string' ||
    data.title.trim().length < BOOK_LIMITS.titleMin
  ) {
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
    addError('status', `status must be one of: ${BOOK_STATUSES.join(', ')}`);
  }

  if (data.notes !== undefined && data.notes !== null) {
    if (typeof data.notes !== 'string') {
      addError('notes', 'notes must be a string');
    } else if (data.notes.length > BOOK_LIMITS.notesMax) {
      addError(
        'notes',
        `notes must be at most ${BOOK_LIMITS.notesMax} characters`
      );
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

export function validateCoverUploadRequest(
  input: unknown
): BookValidationResult {
  const errors: string[] = [];
  const fieldErrors: FieldError[] = [];

  const addError = (field: string, message: string) => {
    errors.push(message);
    fieldErrors.push({ field, message });
  };

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    addError('cover', 'request body must be a JSON object');
    return { isValid: false, errors, fieldErrors };
  }

  const data = input as Record<string, unknown>;

  for (const key of Object.keys(data)) {
    if (!ALLOWED_COVER_UPLOAD_FIELDS.has(key)) {
      addError(key, `unknown field "${key}" is not allowed`);
    }
  }

  if (
    data.contentType !== undefined &&
    !isAllowedCoverContentType(data.contentType)
  ) {
    addError(
      'contentType',
      `contentType must be one of: ${ALLOWED_COVER_CONTENT_TYPES.join(', ')}`
    );
  }

  if (data.fileName !== undefined) {
    if (
      typeof data.fileName !== 'string' ||
      data.fileName.trim().length === 0 ||
      data.fileName.length > 255
    ) {
      addError(
        'fileName',
        'fileName must be a non-empty string up to 255 characters'
      );
    }
  }

  for (const [fieldName, rawSize] of [
    ['contentLength', data.contentLength],
    ['size', data.size],
  ] as const) {
    if (
      rawSize !== undefined &&
      (typeof rawSize !== 'number' ||
        !Number.isInteger(rawSize) ||
        rawSize < 1 ||
        rawSize > BOOK_LIMITS.maxCoverBytes)
    ) {
      addError(
        fieldName,
        `${fieldName} must be between 1 and ${BOOK_LIMITS.maxCoverBytes} bytes (max 2 MB)`
      );
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    fieldErrors,
  };
}
