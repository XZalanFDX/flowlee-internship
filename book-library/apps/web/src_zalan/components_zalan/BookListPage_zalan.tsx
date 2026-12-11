import { useState } from 'react';
import type { Book } from '@book-library/shared';
import { useBooks } from '../api_zalan/bookQueries_zalan';
import { appConfig } from '../config_zalan';
import { en } from '../i18n_zalan/en_zalan';
import { BookCard } from './BookCard_zalan';
import { BookFormModal } from './BookFormModal_zalan';
import { BookListControls, type StatusFilter } from './BookListControls_zalan';
import { BookListSkeleton } from './BookListSkeleton_zalan';
import { ChatPanel } from './ChatPanel_zalan';
import { Button } from './ui_zalan/Button_zalan';

export function BookListPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);

  const booksQuery = useBooks({
    status: statusFilter === 'all' ? undefined : statusFilter,
  });

  const handleOpenCreate = () => {
    setSelectedBook(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (book: Book) => {
    setSelectedBook(book);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedBook(null);
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const books = (booksQuery.data ?? []).filter((book) => {
    if (statusFilter !== 'all' && book.status !== statusFilter) {
      return false;
    }
    if (!normalizedSearch) {
      return true;
    }
    return (
      book.title.toLowerCase().includes(normalizedSearch) ||
      book.author.toLowerCase().includes(normalizedSearch)
    );
  });
  const hasActiveFilters = statusFilter !== 'all' || Boolean(normalizedSearch);

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <div
        className={`mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8 ${
          isChatOpen ? 'max-w-7xl' : 'max-w-6xl'
        }`}
      >
        <div className={isChatOpen ? 'lg:flex lg:items-start lg:gap-6' : ''}>
          <main className="min-w-0 flex-1">
            <header className="mb-8 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {en.app.title}
                </h1>
                <p className="mt-1 text-sm text-slate-700">{en.app.subtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {booksQuery.isFetching && !booksQuery.isLoading && (
                  <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-800">
                    {en.bookList.refreshingLabel}
                  </span>
                )}
                {appConfig.useMock && (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
                    {en.app.mockModeBadge}
                  </span>
                )}
                {appConfig.mockForceError && (
                  <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-900">
                    {en.app.forceErrorBadge}
                  </span>
                )}
                <Button
                  variant={isChatOpen ? 'secondary' : 'primary'}
                  onClick={() => setIsChatOpen((prev) => !prev)}
                  aria-expanded={isChatOpen}
                >
                  {isChatOpen ? en.chat.closeButton : en.chat.openButton}
                </Button>
              </div>
            </header>

        <section
          aria-label={en.controls.sectionAriaLabel}
          className="mb-6"
        >
          <BookListControls
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onAddBookClick={handleOpenCreate}
          />
        </section>

        <section aria-label={en.bookList.sectionAriaLabel}>
          {booksQuery.isLoading && (
            <div className="space-y-4">
              <p className="text-sm font-medium text-slate-700">
                {en.bookList.loadingLabel}
              </p>
              <BookListSkeleton />
            </div>
          )}

          {booksQuery.isError && (
            <div
              role="alert"
              className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm sm:p-8"
            >
              <h2 className="text-lg font-semibold text-slate-900">
                {en.bookList.errorTitle}
              </h2>
              <p className="mt-2 text-sm text-rose-800">
                {booksQuery.error.statusCode > 0
                  ? `(${booksQuery.error.statusCode}) ${booksQuery.error.message}`
                  : booksQuery.error.message}
              </p>
              <div className="mt-5">
                <Button variant="danger" onClick={() => booksQuery.refetch()}>
                  {en.bookList.tryAgainButton}
                </Button>
              </div>
            </div>
          )}

          {!booksQuery.isLoading && !booksQuery.isError && books.length === 0 && (
            <div className="mx-auto max-w-lg rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm sm:p-10">
              <h2 className="text-lg font-semibold text-slate-900">
                {en.bookList.emptyTitle}
              </h2>
              <p className="mt-2 text-sm text-slate-700">
                {hasActiveFilters
                  ? en.bookList.emptyFilteredDescription
                  : en.bookList.emptyLibraryDescription}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <Button variant="primary" onClick={handleOpenCreate}>
                  {en.controls.addBookButton}
                </Button>
              </div>
            </div>
          )}

          {!booksQuery.isLoading && !booksQuery.isError && books.length > 0 && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {books.map((book) => (
                <BookCard
                  key={book.bookId}
                  book={book}
                  onSelect={handleOpenEdit}
                />
              ))}
            </div>
          )}
        </section>
          </main>

          <ChatPanel
            isOpen={isChatOpen}
            onClose={() => setIsChatOpen(false)}
          />
        </div>
      </div>

      {isModalOpen && (
        <BookFormModal
          key={selectedBook?.bookId ?? 'new'}
          book={selectedBook}
          onClose={handleCloseModal}
        />
      )}
    </div>
  );
}
