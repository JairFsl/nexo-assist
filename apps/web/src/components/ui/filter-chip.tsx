import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

interface FilterChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  count?: number | undefined
  active?: boolean
}

/** Rounded filter toggle with an optional counter, used in the analyst conversation list. */
export function FilterChip({
  label,
  count,
  active = false,
  className,
  type = 'button',
  ...props
}: FilterChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-[9px] py-1.5 text-label font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta',
        active ? 'bg-primary-soft text-primary-text' : 'bg-desk text-ink-2 hover:bg-rule',
        className,
      )}
      {...props}
    >
      {label}
      {count !== undefined && (
        <span className={cn('font-semibold tabular-nums', !active && 'text-ink-3')}>{count}</span>
      )}
    </button>
  )
}
