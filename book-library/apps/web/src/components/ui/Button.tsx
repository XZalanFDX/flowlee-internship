import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'dangerOutline'
  | 'ghost'
  | 'filter'
  | 'filterActive';

export type ButtonSize = 'md' | 'sm' | 'icon';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 focus-visible:ring-indigo-600',
  secondary:
    'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 focus-visible:ring-indigo-600',
  danger:
    'bg-rose-700 text-white shadow-sm hover:bg-rose-800 focus-visible:ring-rose-600',
  dangerOutline:
    'border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 focus-visible:ring-rose-600',
  ghost:
    'text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-indigo-600',
  filter:
    'bg-slate-100 text-slate-800 hover:bg-slate-200 focus-visible:ring-indigo-600',
  filterActive:
    'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 focus-visible:ring-indigo-600',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-11 min-w-11 px-4 py-2 text-sm',
  sm: 'min-h-11 min-w-11 px-3.5 py-2 text-sm',
  icon: 'min-h-11 min-w-11 p-2',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center rounded-lg font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
