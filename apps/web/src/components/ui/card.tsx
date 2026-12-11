import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

/** Raised white surface with the prototype's inner hairline and two-layer shadow (draft and ticket cards). */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl bg-paper shadow-card outline -outline-offset-1 outline-stroke-soft',
        className,
      )}
      {...props}
    />
  )
}
