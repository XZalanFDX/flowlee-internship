import { useEffect, useRef, useState } from 'react';
import { useCoverViewUrl } from '../api_zalan/bookQueries_zalan';
import { en } from '../i18n_zalan/en_zalan';

interface BookCoverProps {
  bookId: string;
  title: string;
  coverKey?: string;
}

export function BookCover({ bookId, title, coverKey }: BookCoverProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '100px' }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const hasCoverKey = Boolean(coverKey);
  const coverQuery = useCoverViewUrl(bookId, isVisible && hasCoverKey);
  const viewUrl = coverQuery.data?.viewUrl;
  const shouldRenderImage =
    hasCoverKey &&
    Boolean(viewUrl) &&
    !coverQuery.isError &&
    failedUrl !== viewUrl;

  return (
    <div
      ref={containerRef}
      className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-slate-100"
    >
      {shouldRenderImage && viewUrl ? (
        <img
          src={viewUrl}
          alt={en.cover.altText(title)}
          className="h-full w-full object-cover"
          onError={() => setFailedUrl(viewUrl)}
        />
      ) : (
        <div
          aria-label={en.cover.noCoverLabel}
          className="flex h-full w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-gradient-to-br from-slate-100 to-slate-200/80 p-4 text-center text-slate-600"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
            className="h-10 w-10 text-slate-500"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25"
            />
          </svg>
          <span className="mt-2 text-xs font-medium text-slate-700">
            {isVisible && hasCoverKey && coverQuery.isLoading
              ? en.cover.loadingLabel
              : en.cover.noCoverLabel}
          </span>
        </div>
      )}
    </div>
  );
}
