import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Keyboard shortcut hint rendered inside a solid button. */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex items-center rounded-md bg-white/14 px-[5px] py-px font-sans text-caption font-normal text-white/80',
        className,
      )}
    >
      {children}
    </kbd>
  )
}
