import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

interface OptionChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean
}

/** Quick-reply option shown under an agent question (e.g. "Só eu", "Minha equipe"). */
export function OptionChip({
  selected = false,
  className,
  type = 'button',
  ...props
}: OptionChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex items-center gap-[7px] rounded-lg px-3 py-[7px] text-ui font-medium outline -outline-offset-1 transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta',
        'disabled:pointer-events-none disabled:opacity-55',
        selected
          ? 'bg-primary-soft text-primary-text outline-primary'
          : 'bg-paper text-ink outline-rule hover:bg-desk',
        className,
      )}
      {...props}
    />
  )
}
