import { cn } from '@/lib/cn'

interface CountBadgeProps {
  count: number
  size?: 'sm' | 'md'
  label?: string
  className?: string
}

/** Solid CTA counter for unread messages (md) and the rail's pending conversations (sm, ringed). */
export function CountBadge({ count, size = 'md', label, className }: CountBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-cta font-bold text-white tabular-nums',
        size === 'md'
          ? 'h-5 min-w-5 px-1.5 text-caption'
          : 'h-4 min-w-4 px-[5px] text-badge ring-2 ring-desk',
        className,
      )}
    >
      <span aria-hidden={label ? true : undefined}>{count}</span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  )
}
