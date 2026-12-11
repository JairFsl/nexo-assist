import { Check } from 'lucide-react'
import { useId, type InputHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'id'> {
  label: string
}

/** Native checkbox styled like the prototype (18px, CTA fill when checked). */
export function Checkbox({ label, className, ...props }: CheckboxProps) {
  const id = useId()

  return (
    <label
      htmlFor={id}
      className={cn(
        'inline-flex cursor-pointer items-center gap-[9px] has-disabled:cursor-not-allowed has-disabled:opacity-55',
        className,
      )}
    >
      <span className="relative inline-flex size-[18px] shrink-0">
        <input
          id={id}
          type="checkbox"
          className="peer size-full cursor-pointer appearance-none rounded-md bg-paper outline -outline-offset-1 outline-stroke transition-colors checked:bg-cta checked:outline-cta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta disabled:cursor-not-allowed"
          {...props}
        />
        <Check
          size={12}
          strokeWidth={3}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-auto text-white opacity-0 peer-checked:opacity-100"
        />
      </span>
      <span className="text-ui text-ink-2">{label}</span>
    </label>
  )
}
