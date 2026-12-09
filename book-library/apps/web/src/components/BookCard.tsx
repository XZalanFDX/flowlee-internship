import type { Book } from '@book-library/shared';
import { BookCover } from './BookCover';
import { BookStatusBadge } from './BookStatusBadge';

interface BookCardProps {
  book: Book;
  onSelect?: (book: Book) => void;
}

export function BookCard({ book, onSelect }: BookCardProps) {
  return (
    <article
      onClick={onSelect ? () => onSelect(book) : undefined}
      className={`group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md ${
        onSelect ? 'cursor-pointer' : ''
      }`}
    >
      <BookCover bookId={book.bookId} title={book.title} coverKey={book.coverKey} />

      <div className="mt-4 flex flex-1 flex-col justify-between gap-3">
        <div>
          <h2 className="line-clamp-2 text-base font-semibold text-slate-900">
            {book.title}
          </h2>
          <p className="mt-1 line-clamp-1 text-sm text-slate-600">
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
