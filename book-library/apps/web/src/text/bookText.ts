import type { BookStatus } from '@book-library/shared';

export const BOOK_STATUS_LABELS: Record<BookStatus, string> = {
  to_read: 'To Read',
  reading: 'Reading',
  finished: 'Finished',
};

export const BOOK_PAGE_TEXT = {
  appTitle: 'Book library',
  appSubtitle: 'Track what you want to read, what you are reading, and what you have finished.',
  addBookButton: 'Add book',
  addBookPlaceholderNotice:
    'The Add book modal will be connected here in the next step.',
  dismissNotice: 'Dismiss',
  searchPlaceholder: 'Search by title or author...',
  searchLabel: 'Search books',
  statusAllLabel: 'All',
  statusFilterLabel: 'Filter by status',
  loadingLabel: 'Loading your library...',
  refreshingLabel: 'Refreshing...',
  emptyTitle: 'No books found',
  emptyDescription:
    'Your library has no books matching the current filter. Try clearing the filter or add a new book.',
  emptyLibraryDescription:
    'Your library is empty. Add your first book to get started.',
  errorTitle: 'Could not load books',
  tryAgainButton: 'Try again',
  noCoverLabel: 'No cover',
} as const;
