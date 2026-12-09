import { useEffect, useState } from 'react';
import { useBooks } from '../api/bookQueries';
import { appConfig } from '../config';
import { BOOK_PAGE_TEXT } from '../text/bookText';
import { BookCard } from './BookCard';
import { BookListControls, type StatusFilter } from './BookListControls';
import { BookListSkeleton } from './BookListSkeleton';

interface BookListPageProps {
  onAddBook?: () => void;
}

export function BookListPage({ onAddBook }: BookListPageProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showAddPlaceholder, setShowAddPlaceholder] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const booksQuery = useBooks({
    status: statusFilter === 'all' ? undefined : statusFilter,
    q: debouncedSearch || undefined,
  });

  const handleAddBookClick = () => {
    if (onAddBook) {
      onAddBook();
      return;
    }
    setShowAddPlaceholder(true);
  };

  const books = booksQuery.data ?? [];
  const hasActiveFilters = statusFilter !== 'all' || Boolean(debouncedSearch);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              {BOOK_PAGE_TEXT.appTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {BOOK_PAGE_TEXT.appSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {booksQuery.isFetching && !booksQuery.isLoading && (
              <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-medium text-slate-700">
                {BOOK_PAGE_TEXT.refreshingLabel}
              </span>
            )}
            {appConfig.useMock && (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                Mock mode
              </span>
            )}
            {appConfig.mockForceError && (
              <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-medium text-rose-800">
                Force error mode
              </span>
            )}
          </div>
        </header>

        <section aria-label="Library controls" className="mb-6 space-y-4">
          <BookListControls
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onAddBookClick={handleAddBookClick}
          />

          {showAddPlaceholder && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900"
            >
              <span>{BOOK_PAGE_TEXT.addBookPlaceholderNotice}</span>
              <button
                type="button"
                onClick={() => setShowAddPlaceholder(false)}
                className="font-medium text-indigo-700 underline hover:text-indigo-900"
              >
                {BOOK_PAGE_TEXT.dismissNotice}
              </button>
            </div>
          )}
        </section>

        <section aria-label="Books">
          {booksQuery.isLoading && (
            <div className="space-y-4">
              <p className="text-sm font-medium text-slate-500">
                {BOOK_PAGE_TEXT.loadingLabel}
              </p>
              <BookListSkeleton />
            </div>
          )}

          {booksQuery.isError && (
            <div
              role="alert"
              className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm"
            >
              <h2 className="text-lg font-semibold text-slate-900">
                {BOOK_PAGE_TEXT.errorTitle}
              </h2>
              <p className="mt-2 text-sm text-rose-700">
                {booksQuery.error.statusCode > 0
                  ? `(${booksQuery.error.statusCode}) ${booksQuery.error.message}`
                  : booksQuery.error.message}
              </p>
              <button
                type="button"
                onClick={() => booksQuery.refetch()}
                className="mt-5 inline-flex items-center justify-center rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
              >
                {BOOK_PAGE_TEXT.tryAgainButton}
              </button>
            </div>
          )}

          {!booksQuery.isLoading && !booksQuery.isError && books.length === 0 && (
            <div className="mx-auto max-w-lg rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">
                {BOOK_PAGE_TEXT.emptyTitle}
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                {hasActiveFilters
                  ? BOOK_PAGE_TEXT.emptyDescription
                  : BOOK_PAGE_TEXT.emptyLibraryDescription}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleAddBookClick}
                  className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                >
                  {BOOK_PAGE_TEXT.addBookButton}
                </button>
              </div>
            </div>
          )}

          {!booksQuery.isLoading && !booksQuery.isError && books.length > 0 && (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {books.map((book) => (
                <BookCard key={book.bookId} book={book} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
