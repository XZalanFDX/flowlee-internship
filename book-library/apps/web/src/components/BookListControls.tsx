import { BOOK_STATUSES, type BookStatus } from '@book-library/shared';
import { BOOK_PAGE_TEXT, BOOK_STATUS_LABELS } from '../text/bookText';

export type StatusFilter = BookStatus | 'all';

interface BookListControlsProps {
  statusFilter: StatusFilter;
  onStatusFilterChange: (status: StatusFilter) => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onAddBookClick: () => void;
}

const FILTER_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: BOOK_PAGE_TEXT.statusAllLabel },
  ...BOOK_STATUSES.map((status) => ({
    value: status,
    label: BOOK_STATUS_LABELS[status],
  })),
];

export function BookListControls({
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchQueryChange,
  onAddBookClick,
}: BookListControlsProps) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
      <div
        role="group"
        aria-label={BOOK_PAGE_TEXT.statusFilterLabel}
        className="flex flex-wrap gap-1.5"
      >
        {FILTER_OPTIONS.map((option) => {
          const isActive = statusFilter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => onStatusFilterChange(option.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:min-w-[24rem]">
        <div className="relative flex-1">
          <label htmlFor="book-search" className="sr-only">
            {BOOK_PAGE_TEXT.searchLabel}
          </label>
          <input
            id="book-search"
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder={BOOK_PAGE_TEXT.searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </div>

        <button
          type="button"
          onClick={onAddBookClick}
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          {BOOK_PAGE_TEXT.addBookButton}
        </button>
      </div>
    </div>
  );
}
