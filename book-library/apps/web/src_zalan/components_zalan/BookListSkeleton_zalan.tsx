import { en } from '../i18n_zalan/en_zalan';

export function BookListSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label={en.bookList.loadingAriaLabel}
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      {Array.from({ length: 8 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="aspect-[3/4] w-full rounded-lg bg-slate-200" />
          <div className="mt-4 space-y-2.5">
            <div className="h-4 w-3/4 rounded bg-slate-200" />
            <div className="h-3.5 w-1/2 rounded bg-slate-200" />
            <div className="pt-1">
              <div className="h-6 w-20 rounded-full bg-slate-200" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
