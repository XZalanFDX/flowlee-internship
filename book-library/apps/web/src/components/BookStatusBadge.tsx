import type { BookStatus } from '@book-library/shared';
import { BOOK_STATUS_LABELS } from '../text/bookText';

const STATUS_BADGE_CLASSES: Record<BookStatus, string> = {
  to_read: 'bg-amber-100 text-amber-800 ring-amber-600/20',
  reading: 'bg-sky-100 text-sky-800 ring-sky-600/20',
  finished: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
};

interface BookStatusBadgeProps {
  status: BookStatus;
}

export function BookStatusBadge({ status }: BookStatusBadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_BADGE_CLASSES[status]}`}
    >
      {BOOK_STATUS_LABELS[status]}
    </span>
  );
}
