import { cn } from '@/lib/cn'

export type StatusTone =
  'success' | 'warning' | 'danger' | 'primary' | 'neutral-soft' | 'neutral' | 'neutral-strong'

const toneClasses: Record<StatusTone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  primary: 'bg-primary',
  'neutral-soft': 'bg-dot-soft',
  neutral: 'bg-dot',
  'neutral-strong': 'bg-dot-strong',
}

interface StatusDotProps {
  tone: StatusTone
  size?: 6 | 7 | 8
  className?: string
}

/** Small colored dot that signals a status (ticket state, presence, priority). */
export function StatusDot({ tone, size = 6, className }: StatusDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block shrink-0 rounded-full', toneClasses[tone], className)}
      style={{ width: size, height: size }}
    />
  )
}
