import type { LucideIcon } from 'lucide-react'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  label: string
  icon?: LucideIcon
  labelAction?: ReactNode
  trailing?: ReactNode
  error?: string | undefined
}

/** Labelled input with leading icon, optional trailing control and inline error, as in the login form. */
export function TextField({
  label,
  icon: Icon,
  labelAction,
  trailing,
  error,
  className,
  'aria-describedby': describedBy,
  'aria-invalid': ariaInvalid,
  ...props
}: TextFieldProps) {
  const id = useId()
  const errorId = `${id}-error`

  return (
    <div className={cn('grid grid-cols-[1fr_auto] items-center gap-y-2', className)}>
      <label htmlFor={id} className="text-ui font-medium text-ink">
        {label}
      </label>
      <div
        className={cn(
          'group col-span-2 flex h-11 items-center gap-2.5 rounded-lg bg-paper pr-2 pl-3.5 shadow-input outline -outline-offset-1 outline-stroke transition-colors',
          'focus-within:shadow-none focus-within:outline-[1.5px] focus-within:-outline-offset-[1.5px] focus-within:outline-cta',
          error && 'outline-danger focus-within:outline-danger',
        )}
      >
        {Icon && (
          <Icon
            size={16}
            aria-hidden="true"
            className="shrink-0 text-ink-3 group-focus-within:text-primary-text"
          />
        )}
        <input
          {...props}
          id={id}
          aria-invalid={error ? true : ariaInvalid}
          aria-describedby={[describedBy, error && errorId].filter(Boolean).join(' ') || undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3 [&[type=password]]:tracking-[2px]"
        />
        {trailing}
      </div>
      {labelAction && <div className="col-start-2 row-start-1">{labelAction}</div>}
      {error && (
        <p id={errorId} role="alert" className="col-span-2 text-label text-danger-text">
          {error}
        </p>
      )}
    </div>
  )
}
