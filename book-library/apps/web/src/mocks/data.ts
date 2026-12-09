import type { Book } from '@book-library/shared';

export const SEED_COVER_URLS: Readonly<Record<string, string>> = {
  'covers/book-01/seed':
    'https://covers.openlibrary.org/b/id/12539702-L.jpg?default=false',
  'covers/book-02/seed':
    'https://covers.openlibrary.org/b/id/8605114-L.jpg?default=false',
  'covers/book-03/seed':
    'https://covers.openlibrary.org/b/id/8434671-L.jpg?default=false',
  'covers/book-04/seed':
    'https://covers.openlibrary.org/b/id/11481354-L.jpg?default=false',
  'covers/book-05/seed':
    'https://covers.openlibrary.org/b/id/11200092-L.jpg?default=false',
  'covers/book-06/seed':
    'https://covers.openlibrary.org/b/id/7087623-L.jpg?default=false',
  'covers/book-07/seed':
    'https://covers.openlibrary.org/b/id/8634250-L.jpg?default=false',
  'covers/book-08/seed':
    'https://covers.openlibrary.org/b/id/14627509-L.jpg?default=false',
  'covers/book-09/seed':
    'https://covers.openlibrary.org/b/id/10143650-L.jpg?default=false',
  'covers/book-10/seed':
    'https://covers.openlibrary.org/b/id/13290711-L.jpg?default=false',
};

export const SEED_BOOKS: readonly Book[] = [
  {
    bookId: 'book-01',
    title: 'Atomic Habits',
    author: 'James Clear',
    status: 'finished',
    notes:
      'Great framework for building small daily routines and breaking bad habits.',
    coverKey: 'covers/book-01/seed',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-18T14:20:00.000Z',
  },
  {
    bookId: 'book-02',
    title: 'Clean Architecture',
    author: 'Robert C. Martin',
    status: 'reading',
    notes:
      'Chapters on dependency inversion and component boundaries are especially relevant.',
    coverKey: 'covers/book-02/seed',
    createdAt: '2026-11-03T11:15:00.000Z',
    updatedAt: '2026-12-02T16:45:00.000Z',
  },
  {
    bookId: 'book-03',
    title: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann',
    status: 'reading',
    notes: 'Currently on Chapter 7: Transactions and weak isolation levels.',
    coverKey: 'covers/book-03/seed',
    createdAt: '2026-10-15T08:30:00.000Z',
    updatedAt: '2026-12-05T19:10:00.000Z',
  },
  {
    bookId: 'book-04',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'finished',
    notes: 'Classic sci-fi world-building with memorable political intrigue.',
    coverKey: 'covers/book-04/seed',
    createdAt: '2026-09-20T18:00:00.000Z',
    updatedAt: '2026-10-12T21:00:00.000Z',
  },
  {
    bookId: 'book-05',
    title: 'Project Hail Mary',
    author: 'Andy Weir',
    status: 'finished',
    notes: 'Fast-paced problem solving and an unforgettable friendship.',
    coverKey: 'covers/book-05/seed',
    createdAt: '2026-10-02T12:00:00.000Z',
    updatedAt: '2026-10-25T20:30:00.000Z',
  },
  {
    bookId: 'book-06',
    title: 'Refactoring',
    author: 'Martin Fowler',
    status: 'to_read',
    notes: 'Recommended for improving legacy TypeScript and Node codebases.',
    coverKey: 'covers/book-06/seed',
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
  },
  {
    bookId: 'book-07',
    title: 'Sapiens: A Brief History of Humankind',
    author: 'Yuval Noah Harari',
    status: 'to_read',
    coverKey: 'covers/book-07/seed',
    createdAt: '2026-11-14T15:40:00.000Z',
    updatedAt: '2026-11-14T15:40:00.000Z',
  },
  {
    bookId: 'book-08',
    title: 'The Hobbit',
    author: 'J.R.R. Tolkien',
    status: 'finished',
    notes: 'Cozy adventure and a timeless comfort read.',
    coverKey: 'covers/book-08/seed',
    createdAt: '2026-08-05T17:20:00.000Z',
    updatedAt: '2026-08-29T22:00:00.000Z',
  },
  {
    bookId: 'book-09',
    title: 'The Pragmatic Programmer',
    author: 'David Thomas, Andrew Hunt',
    status: 'reading',
    notes:
      'Re-reading the 20th anniversary edition; tracer bullets and orthogonality.',
    coverKey: 'covers/book-09/seed',
    createdAt: '2026-11-22T09:30:00.000Z',
    updatedAt: '2026-12-01T13:05:00.000Z',
  },
  {
    bookId: 'book-10',
    title: 'Thinking, Fast and Slow',
    author: 'Daniel Kahneman',
    status: 'to_read',
    notes: 'Focus on cognitive biases in decision making.',
    coverKey: 'covers/book-10/seed',
    createdAt: '2026-11-28T16:00:00.000Z',
    updatedAt: '2026-11-28T16:00:00.000Z',
  },
];

export function createInitialMockBooks(): Book[] {
  return SEED_BOOKS.map((book) => ({ ...book }));
}

export function createInitialMockCovers(): Map<string, string> {
  return new Map(Object.entries(SEED_COVER_URLS));
}
