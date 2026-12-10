import type { KeyboardEvent } from 'react';
import type { Book } from '@book-library/shared';
import { en } from '../i18n_zalan/en_zalan';
import { BookCover } from './BookCover_zalan';
import { BookStatusBadge } from './BookStatusBadge_zalan';

interface BookCardProps {
  book: Book;
  onSelect?: (book: Book) => void;
}

export function BookCard({ book, onSelect }: BookCardProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!onSelect) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(book);
    }
  };

  return (
    <article
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={
        onSelect ? en.bookCard.openAriaLabel(book.title, book.author) : undefined
      }
      onClick={onSelect ? () => onSelect(book) : undefined}
      onKeyDown={onSelect ? handleKeyDown : undefined}
      className={`group flex min-h-11 min-w-11 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
        onSelect ? 'cursor-pointer' : ''
      }`}
    >
      <BookCover bookId={book.bookId} title={book.title} coverKey={book.coverKey} />

      <div className="mt-4 flex flex-1 flex-col justify-between gap-3">
        <div>
          <h2 className="line-clamp-2 text-base font-semibold text-slate-900">
            {book.title}
          </h2>
          <p className="mt-1 line-clamp-1 text-sm text-slate-700">
            {book.author}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1">
          <BookStatusBadge status={book.status} />
        </div>
      </div>
    </article>
  );
}
