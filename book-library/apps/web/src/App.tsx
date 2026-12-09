import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BOOK_API_ROUTES,
  BOOK_LIMITS,
  BOOK_STATUSES,
  validateBook,
  type ApiErrorResponse,
  type Book,
  type BookResponse,
  type BookStatus,
  type CreateBookInput,
  type ListBooksResponse,
} from '@book-library/shared';
import { appConfig } from './config';

const STATUS_LABELS: Record<BookStatus, string> = {
  to_read: 'To Read',
  reading: 'Reading',
  finished: 'Finished',
};

function buildApiUrl(path: string): string {
  const base = appConfig.apiBaseUrl.replace(/\/+$/, '');
  return base ? `${base}${path}` : path;
}

function buildHeaders(includeJson = false): HeadersInit {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (appConfig.apiKey) {
    headers['x-api-key'] = appConfig.apiKey;
  }
  return headers;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as Partial<ApiErrorResponse>;
    if (data.errors?.length) {
      return data.errors.join(', ');
    }
    if (data.message) {
      return data.message;
    }
  } catch {
    // Ignore JSON parse errors and fall back to status text.
  }
  return `Request failed with status ${response.status}`;
}

export default function App() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [status, setStatus] = useState<BookStatus>(BOOK_LIMITS.defaultStatus);
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [statusFilter, setStatusFilter] = useState<BookStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const booksQueryKey = ['books', statusFilter, searchQuery] as const;

  const booksQuery = useQuery<Book[], Error>({
    queryKey: booksQueryKey,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') {
        params.set('status', statusFilter);
      }
      if (searchQuery.trim()) {
        params.set('q', searchQuery.trim());
      }
      const query = params.toString();
      const route = `${BOOK_API_ROUTES.listBooks.path()}${query ? `?${query}` : ''}`;
      const response = await fetch(buildApiUrl(route), {
        headers: buildHeaders(),
      });
      if (!response.ok) {
        throw new Error(await parseErrorMessage(response));
      }
      const data = (await response.json()) as ListBooksResponse;
      return data.books;
    },
  });

  const addBookMutation = useMutation<Book, Error, CreateBookInput>({
    mutationFn: async (input) => {
      const response = await fetch(
        buildApiUrl(BOOK_API_ROUTES.createBook.path()),
        {
          method: BOOK_API_ROUTES.createBook.method,
          headers: buildHeaders(true),
          body: JSON.stringify(input),
        }
      );
      if (!response.ok) {
        throw new Error(await parseErrorMessage(response));
      }
      const data = (await response.json()) as BookResponse;
      return data.book;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['books'] });
      setTitle('');
      setAuthor('');
      setStatus(BOOK_LIMITS.defaultStatus);
      setNotes('');
      setSubmitted(false);
    },
  });

  const deleteBookMutation = useMutation<void, Error, string>({
    mutationFn: async (bookId) => {
      const response = await fetch(
        buildApiUrl(BOOK_API_ROUTES.deleteBook.path(bookId)),
        {
          method: BOOK_API_ROUTES.deleteBook.method,
          headers: buildHeaders(),
        }
      );
      if (!response.ok) {
        throw new Error(await parseErrorMessage(response));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['books'] });
    },
  });

  const draftInput: CreateBookInput = {
    title,
    author,
    status,
    notes: notes || undefined,
  };

  const validation = validateBook(draftInput);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (!validation.isValid) {
      return;
    }
    addBookMutation.mutate(draftInput);
  };

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-10">
      <header className="mb-8 border-b border-slate-200 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Book Library
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              React + Vite + Tailwind CSS + TanStack Query +{' '}
              <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-800">
                @book-library/shared
              </code>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                appConfig.useMock
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {appConfig.useMock ? 'MSW Mock Active' : 'Live API Mode'}
            </span>
            {appConfig.mockForceError && (
              <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-medium text-rose-800">
                Force Error Mode
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="grid gap-8 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Add Book</h2>
          <p className="mt-1 text-xs text-slate-500">
            Validated by <code className="font-mono">validateBook()</code> from{' '}
            <code className="font-mono">@book-library/shared</code> (title max{' '}
            {BOOK_LIMITS.titleMax}, author max {BOOK_LIMITS.authorMax}, notes
            max {BOOK_LIMITS.notesMax}).
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="title"
                className="block text-sm font-medium text-slate-700"
              >
                Title
              </label>
              <input
                id="title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Clean Architecture"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            <div>
              <label
                htmlFor="author"
                className="block text-sm font-medium text-slate-700"
              >
                Author
              </label>
              <input
                id="author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Robert C. Martin"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            <div>
              <label
                htmlFor="status"
                className="block text-sm font-medium text-slate-700"
              >
                Status
              </label>
              <select
                id="status"
                value={status}
                onChange={(e) => setStatus(e.target.value as BookStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              >
                {BOOK_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="notes"
                className="block text-sm font-medium text-slate-700"
              >
                Notes ({notes.length}/{BOOK_LIMITS.notesMax})
              </label>
              <textarea
                id="notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional reading notes..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            {submitted && !validation.isValid && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
              >
                <p className="font-medium">Validation errors:</p>
                <ul className="mt-1 list-disc pl-5">
                  {validation.errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {addBookMutation.isError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
              >
                {addBookMutation.error.message}
              </div>
            )}

            <button
              type="submit"
              disabled={addBookMutation.isPending}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {addBookMutation.isPending ? 'Saving...' : 'Add Book'}
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">
              Books ({booksQuery.data?.length ?? 0})
            </h2>
            <span className="text-xs text-slate-500">
              {booksQuery.isFetching ? 'Loading...' : 'TanStack Query'}
            </span>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, author, notes..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as BookStatus | 'all')
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            >
              <option value="all">All statuses</option>
              {BOOK_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </div>

          {booksQuery.isLoading && (
            <p className="mt-6 text-sm text-slate-500">Loading books...</p>
          )}

          {booksQuery.isError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            >
              Failed to load books: {booksQuery.error.message}
            </div>
          )}

          {!booksQuery.isLoading && !booksQuery.isError && (
            <ul className="mt-4 space-y-3">
              {booksQuery.data?.map((book) => (
                <li
                  key={book.bookId}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        {book.title}
                      </h3>
                      <p className="text-sm text-slate-600">{book.author}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-800">
                        {STATUS_LABELS[book.status]}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteBookMutation.mutate(book.bookId)}
                        disabled={deleteBookMutation.isPending}
                        className="rounded px-2 py-0.5 text-xs font-medium text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {book.notes && (
                    <p className="mt-2 text-xs text-slate-600">{book.notes}</p>
                  )}
                </li>
              ))}
              {booksQuery.data?.length === 0 && (
                <li className="py-6 text-center text-sm text-slate-500">
                  No books match the current filter.
                </li>
              )}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
