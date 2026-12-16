import type { PartOf } from '@nexo/agent'
import { formatDate } from '@nexo/domain/format'
import { STATUS_LABELS } from '@nexo/domain/labels'
import { Card } from '@/components/ui/card'
import { StatusDot } from '@/components/ui/status-dot'
import { cn } from '@/lib/cn'
import { STATUS_TONES } from '@/lib/ticket-display'

interface TicketChoiceProps {
  tickets: PartOf<'ticket_choice'>['tickets']
  chosen: string | null
  disabled: boolean
  onChoose: (ticketId: string) => void
}

/** List of the employee's tickets to pick the one the question is about; the chosen one stays marked. */
export function TicketChoice({ tickets, chosen, disabled, onChoose }: TicketChoiceProps) {
  return (
    <Card role="group" aria-label="Seus chamados">
      {tickets.map((ticket, index) => {
        const selected = chosen === ticket.id
        return (
          <button
            key={ticket.id}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => {
              onChoose(ticket.id)
            }}
            className={cn(
              'flex h-[46px] w-full items-center gap-3.5 px-4 text-left transition-colors',
              'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cta',
              index > 0 && 'border-t border-rule',
              selected ? 'bg-selected' : 'enabled:hover:bg-desk',
              disabled && !selected && 'cursor-default',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'size-4 shrink-0 rounded-full bg-paper',
                selected
                  ? 'shadow-[inset_0_0_0_5px_var(--color-cta)]'
                  : 'shadow-[inset_0_0_0_1.5px_#1b243133]',
              )}
            />
            <span className="text-label font-medium text-ink-3">{ticket.id}</span>
            <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">
              {ticket.title}
            </span>
            <span className="inline-flex items-center gap-1.5 text-label text-ink-3">
              <StatusDot tone={STATUS_TONES[ticket.status]} />
              {STATUS_LABELS[ticket.status]}
            </span>
            <span className="w-11 text-right text-label text-ink-3">
              {formatDate(new Date(ticket.createdAt))}
            </span>
          </button>
        )
      })}
    </Card>
  )
}
