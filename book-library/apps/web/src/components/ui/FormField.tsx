import type { ReactNode } from 'react';

interface FormFieldProps {
  htmlFor: string;
  label: string;
  hint?: string;
  error?: string;
  errorId?: string;
  children: ReactNode;
}

export function FormField({
  htmlFor,
  label,
  hint,
  error,
  errorId,
  children,
}: FormFieldProps) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={htmlFor}
          className="block text-sm font-medium text-slate-800"
        >
          {label}
        </label>
        {hint && <span className="text-xs text-slate-600">{hint}</span>}
      </div>

      <div className="mt-1.5">{children}</div>

      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 text-xs font-medium text-rose-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}
