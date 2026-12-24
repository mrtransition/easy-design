import type { ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** tooltip + aria-label */
  label: string;
  active?: boolean;
}

export function IconButton({ label, active = false, type = 'button', className, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:text-zinc-300 disabled:hover:bg-transparent',
        active && 'bg-blue-50 text-blue-600 hover:bg-blue-50 hover:text-blue-600',
        className,
      )}
      {...rest}
    />
  );
}