import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface SystemDividerProps {
  icon?: LucideIcon
  children: ReactNode
  className?: string
}

/** Centered system event between two hairlines ("Transferida para Suporte N2 · 10:05"). */
export function SystemDivider({ icon: Icon, children, className }: SystemDividerProps) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
      <span className="inline-flex items-center gap-1.5 text-note font-medium text-ink-3">
        {Icon && <Icon size={13} aria-hidden="true" />}
        {children}
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
    </div>
  )
}
