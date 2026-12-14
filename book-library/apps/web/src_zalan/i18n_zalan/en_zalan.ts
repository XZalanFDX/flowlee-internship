import type { BookStatus } from '@book-library/shared';

export const en = {
  app: {
    title: 'Book library',
    subtitle:
      'Track what you want to read, what you are reading, and what you have finished.',
    mockModeBadge: 'Mock mode',
    forceErrorBadge: 'Force error mode',
  },
  statuses: {
    to_read: 'To Read',
    reading: 'Reading',
    finished: 'Finished',
  } satisfies Record<BookStatus, string>,
  controls: {
    sectionAriaLabel: 'Library controls',
    statusFilterAriaLabel: 'Filter by status',
    statusAll: 'All',
    searchLabel: 'Search books',
    searchPlaceholder: 'Search by title or author...',
    addBookButton: 'Add book',
  },
  bookList: {
    sectionAriaLabel: 'Books',
    loadingLabel: 'Loading your library...',
    loadingAriaLabel: 'Loading books',
    refreshingLabel: 'Refreshing...',
    emptyTitle: 'No books found',
    emptyFilteredDescription:
      'Your library has no books matching the current filter. Try clearing the filter or add a new book.',
    emptyLibraryDescription:
      'Your library is empty. Add your first book to get started.',
    errorTitle: 'Could not load books',
    tryAgainButton: 'Try again',
  },
  cover: {
    noCoverLabel: 'No cover',
    loadingLabel: 'Loading cover...',
    altText: (title: string) => `${title} cover`,
  },
  bookCard: {
    openAriaLabel: (title: string, author: string) =>
      `Edit ${title} by ${author}`,
  },
  bookForm: {
    createTitle: 'Add book',
    editTitle: 'Edit book',
    titleLabel: 'Title',
    titlePlaceholder: 'e.g. Clean Architecture',
    authorLabel: 'Author',
    authorPlaceholder: 'e.g. Robert C. Martin',
    statusLabel: 'Status',
    notesLabel: 'Notes',
    notesPlaceholder: 'Optional notes about this book...',
    coverLabel: 'Cover image',
    coverHelp: 'JPEG, PNG, or WebP up to 2 MB.',
    coverInvalidType: 'Cover must be a JPEG, PNG, or WebP image.',
    coverTooLarge: 'Cover image must be 2 MB or smaller.',
    coverPreviewAlt: 'Selected cover preview',
    coverClearSelection: 'Remove selected image',
    saveButton: 'Save',
    savingButton: 'Saving...',
    uploadingCoverButton: 'Uploading cover...',
    cancelButton: 'Cancel',
    deleteButton: 'Delete',
    deletingButton: 'Deleting...',
    deleteConfirmQuestion: 'Are you sure?',
    deleteConfirmDetail: 'This will remove the book and its cover.',
    confirmDeleteButton: 'Yes, delete',
    keepBookButton: 'No, keep it',
    closeAriaLabel: 'Close dialog',
    charCount: (current: number, max: number) => `${current}/${max}`,
  },
  chat: {
    openButton: 'Ask assistant',
    closeButton: 'Close',
    closeAriaLabel: 'Close assistant panel',
    title: 'Book assistant',
    subtitle: 'Ask about your library or manage books.',
    newChatButton: 'New chat',
    emptyPrompt:
      'Ask me what you are reading, add a book, update a status, or get a book recommendation.',
    quickPrompts: [
      'What am I reading?',
      'List all my books',
      'Recommend a book',
    ],
    inputLabel: 'Message to book assistant',
    inputPlaceholder: 'Ask about your books...',
    sendButton: 'Send',
    thinkingLabel: 'Assistant is thinking...',
    errorTitle: 'Could not reach the assistant',
    tryAgainButton: 'Try again',
    userRoleLabel: 'You',
    assistantRoleLabel: 'Assistant',
    charCount: (current: number, max: number) => `${current}/${max}`,
  },
} as const;

export type AppMessages = typeof en;
