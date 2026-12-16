import type { ReactNode } from 'react'
import { StatusDot, type StatusTone } from '@/components/ui/status-dot'
import { toneText } from '@/lib/ticket-display'

interface CardHeadingProps {
  kind: string
  reference: string
  status: { tone: StatusTone; label: string }
  title: string
  description: string
}

/** Eyebrow (kind · reference · status), title and description shared by the ticket and draft cards. */
export function CardHeading({ kind, reference, status, title, description }: CardHeadingProps) {
  return (
    <div className="flex flex-col gap-1.5 px-[18px] pt-4 pb-3.5">
      <div className="flex items-center gap-2 pb-0.5 text-label text-ink-3">
        <span className="font-medium">{kind}</span>
        <span aria-hidden="true" className="size-[3px] rounded-full bg-rule" />
        <span>{reference}</span>
        <span
          className={`ml-auto inline-flex items-center gap-1.5 font-medium ${toneText(status.tone)}`}
        >
          <StatusDot tone={status.tone} />
          {status.label}
        </span>
      </div>
      <h3 className="text-[18px] leading-[1.25] font-semibold tracking-[-0.2px] text-ink">
        {title}
      </h3>
      <p className="text-ui leading-normal whitespace-pre-wrap text-ink-2">{description}</p>
    </div>
  )
}

/** Labeled value in the field grid at the bottom of a card. */
export function CardField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-label text-ink-3">{label}</span>
      <span className="flex items-center gap-1.5 text-body font-medium text-ink">{children}</span>
    </div>
  )
}

/** Row of fields separated from the card heading by a hairline. */
export function CardFields({ children }: { children: ReactNode }) {
  return (
    <div className="px-[18px] pb-4">
      <div className="flex gap-6 border-t border-rule pt-3">{children}</div>
    </div>
  )
}
