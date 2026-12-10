import type { BookStatus } from '@book-library/shared';
import { en } from '../i18n_zalan/en_zalan';

const STATUS_BADGE_CLASSES: Record<BookStatus, string> = {
  to_read: 'bg-amber-100 text-amber-900 ring-amber-700/20',
  reading: 'bg-sky-100 text-sky-900 ring-sky-700/20',
  finished: 'bg-emerald-100 text-emerald-900 ring-emerald-700/20',
};

interface BookStatusBadgeProps {
  status: BookStatus;
}

export function BookStatusBadge({ status }: BookStatusBadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STATUS_BADGE_CLASSES[status]}`}
    >
      {en.statuses[status]}
    </span>
  );
}
