import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { StatusDot } from './status-dot'

type PillTone = 'success' | 'warning' | 'primary' | 'danger'

const toneClasses: Record<PillTone, string> = {
  success: 'bg-success-soft text-success-text',
  warning: 'bg-warning-soft text-warning-text',
  primary: 'bg-primary-soft text-primary-text',
  danger: 'bg-danger-soft text-danger-text',
}

interface PillProps {
  tone: PillTone
  icon?: LucideIcon
  children: ReactNode
  className?: string
}

/** Rounded status pill ("Assistente online", "Disponível", "Aguardando atendente"); shows a dot unless an icon is given. */
export function Pill({ tone, icon: Icon, children, className }: PillProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-[7px] rounded-full px-2.5 py-[5px] text-label font-semibold whitespace-nowrap',
        Icon && 'px-[11px] py-1.5',
        toneClasses[tone],
        className,
      )}
    >
      {Icon ? <Icon size={14} aria-hidden="true" /> : <StatusDot tone={tone} size={7} />}
      {children}
    </span>
  )
}
