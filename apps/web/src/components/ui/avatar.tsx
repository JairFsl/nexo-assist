import { avatarToneFor, getInitials, type AvatarTone } from '@/lib/avatar'
import { cn } from '@/lib/cn'

type AvatarSize = 'sm' | 'md' | 'lg' | 'xl'

const sizeClasses: Record<AvatarSize, string> = {
  sm: 'size-[34px] text-label font-bold',
  md: 'size-9 text-label font-bold',
  lg: 'size-10 text-body font-semibold',
  xl: 'size-[46px] text-title font-semibold',
}

const presenceClasses: Record<AvatarSize, string> = {
  sm: 'right-0 bottom-0 size-2.5',
  md: 'right-0 bottom-0 size-2.5',
  lg: 'right-px bottom-px size-[11px]',
  xl: 'right-px bottom-px size-[11px]',
}

const toneClasses: Record<AvatarTone | 'brand', string> = {
  brand: 'bg-primary-soft text-primary-text',
  blue: 'bg-tone-blue text-tone-blue-text',
  orange: 'bg-tone-orange text-tone-orange-text',
  violet: 'bg-tone-violet text-tone-violet-text',
  green: 'bg-tone-green text-tone-green-text',
  rose: 'bg-tone-rose text-tone-rose-text',
  slate: 'bg-tone-slate text-tone-slate-text',
  amber: 'bg-tone-amber text-tone-amber-text',
}

interface AvatarProps {
  name: string
  size?: AvatarSize
  tone?: AvatarTone | 'brand'
  online?: boolean
  ringClassName?: string
  className?: string
}

/** Initials avatar with optional presence dot; tone defaults to a stable color derived from the name. */
export function Avatar({
  name,
  size = 'md',
  tone,
  online = false,
  ringClassName = 'ring-paper',
  className,
}: AvatarProps) {
  return (
    <span
      role="img"
      aria-label={online ? `${name}, online` : name}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full select-none',
        sizeClasses[size],
        toneClasses[tone ?? avatarToneFor(name)],
        className,
      )}
    >
      <span aria-hidden="true">{getInitials(name)}</span>
      {online && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute rounded-full bg-success ring-2',
            presenceClasses[size],
            ringClassName,
          )}
        />
      )}
    </span>
  )
}
