import { Loader2, type LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-cta font-semibold text-white hover:bg-cta/90',
  secondary:
    'font-medium text-ink-2 shadow-control outline -outline-offset-1 outline-stroke hover:bg-desk',
  ghost: 'font-medium text-ink-2 hover:bg-desk',
  danger: 'bg-danger-soft font-semibold text-danger-text hover:bg-danger/15',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 px-3 text-ui',
  md: 'h-9 gap-[7px] px-3.5 text-ui',
  lg: 'h-11 gap-2 px-4 text-title',
}

const leadingIconPadding: Record<ButtonSize, string> = { sm: 'pl-2.5', md: 'pl-3', lg: 'pl-3.5' }

const iconSizes: Record<ButtonSize, number> = { sm: 14, md: 15, lg: 16 }

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  leadingIcon?: LucideIcon
  trailingIcon?: LucideIcon
  iconSize?: number
  loading?: boolean
}

/** Action button following the prototype variants (primary CTA, outlined, ghost and danger) and sizes. */
export function Button({
  variant = 'primary',
  size = 'md',
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  iconSize = iconSizes[size],
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg whitespace-nowrap transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta',
        'disabled:pointer-events-none disabled:opacity-55',
        variantClasses[variant],
        sizeClasses[size],
        variant === 'primary' && size === 'lg' && 'shadow-cta',
        LeadingIcon && leadingIconPadding[size],
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 size={iconSize} className="animate-spin" aria-hidden="true" />
      ) : (
        LeadingIcon && <LeadingIcon size={iconSize} aria-hidden="true" />
      )}
      {children}
      {TrailingIcon && !loading && <TrailingIcon size={iconSize} aria-hidden="true" />}
    </button>
  )
}
