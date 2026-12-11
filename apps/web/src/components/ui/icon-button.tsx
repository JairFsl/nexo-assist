import type { LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon
  label: string
  iconSize?: number
}

/** Round, icon-only button with an accessible label (search, menu, close). */
export function IconButton({
  icon: Icon,
  label,
  iconSize = 18,
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-desk',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta',
        'disabled:pointer-events-none disabled:opacity-55',
        className,
      )}
      {...props}
    >
      <Icon size={iconSize} aria-hidden="true" />
    </button>
  )
}
