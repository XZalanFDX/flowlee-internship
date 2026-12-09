import { useCoverViewUrl } from '../api/bookQueries';
import { BOOK_PAGE_TEXT } from '../text/bookText';

interface BookCoverProps {
  bookId: string;
  title: string;
  coverKey?: string;
}

export function BookCover({ bookId, title, coverKey }: BookCoverProps) {
  const hasCoverKey = Boolean(coverKey);
  const coverQuery = useCoverViewUrl(bookId, hasCoverKey);
  const viewUrl = coverQuery.data?.viewUrl;

  if (hasCoverKey && viewUrl) {
    return (
      <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-slate-100">
        <img
          src={viewUrl}
          alt={`${title} cover`}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={BOOK_PAGE_TEXT.noCoverLabel}
      className="flex aspect-[3/4] w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200/70 p-4 text-center text-slate-400"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden="true"
        className="h-10 w-10 text-slate-400"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25"
        />
      </svg>
      <span className="mt-2 text-xs font-medium text-slate-500">
        {coverQuery.isLoading ? 'Loading cover...' : BOOK_PAGE_TEXT.noCoverLabel}
      </span>
    </div>
  );
}
