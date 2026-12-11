import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type TagTone = 'primary' | 'success' | 'warning' | 'neutral'

const toneClasses: Record<TagTone, string> = {
  primary: 'bg-primary-soft text-primary-text',
  success: 'bg-success-soft text-success-text',
  warning: 'bg-warning-soft text-warning-text',
  neutral: 'bg-desk text-ink-3',
}

interface TagProps {
  tone: TagTone
  children: ReactNode
  className?: string
}

/** Compact label next to a sender name ("IA", "Suporte N2"). */
export function Tag({ tone, children, className }: TagProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-1.5 py-px text-tag font-semibold',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
