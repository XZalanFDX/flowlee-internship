import { BOOK_STATUSES, type BookStatus } from '@book-library/shared';
import { en } from '../i18n_zalan/en_zalan';
import { Button } from './ui_zalan/Button_zalan';

export type StatusFilter = BookStatus | 'all';

interface BookListControlsProps {
  statusFilter: StatusFilter;
  onStatusFilterChange: (status: StatusFilter) => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onAddBookClick: () => void;
}

const FILTER_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: en.controls.statusAll },
  ...BOOK_STATUSES.map((status) => ({
    value: status,
    label: en.statuses[status],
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
        aria-label={en.controls.statusFilterAriaLabel}
        className="flex flex-wrap gap-2"
      >
        {FILTER_OPTIONS.map((option) => {
          const isActive = statusFilter === option.value;
          return (
            <Button
              key={option.value}
              size="sm"
              variant={isActive ? 'filterActive' : 'filter'}
              aria-pressed={isActive}
              onClick={() => onStatusFilterChange(option.value)}
            >
              {option.label}
            </Button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:min-w-[24rem]">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="book-search" className="sr-only">
            {en.controls.searchLabel}
          </label>
          <input
            id="book-search"
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder={en.controls.searchPlaceholder}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:border-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
          />
        </div>

        <Button
          variant="primary"
          onClick={onAddBookClick}
          className="w-full shrink-0 sm:w-auto"
        >
          {en.controls.addBookButton}
        </Button>
      </div>
    </div>
  );
}
