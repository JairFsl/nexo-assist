import type { TicketCard as TicketCardData } from '@nexo/agent'
import { formatDateTime, formatDaysAgo } from '@nexo/domain/format'
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '@nexo/domain/labels'
import { Card } from '@/components/ui/card'
import { StatusDot } from '@/components/ui/status-dot'
import { PRIORITY_TONES, STATUS_TONES } from '@/lib/ticket-display'
import { CardField, CardFields, CardHeading } from './card-parts'

/** Ticket as the agent showed it: status, category, priority, dates and whether the SLA is overdue. */
export function TicketCard({ ticket, now }: { ticket: TicketCardData; now: Date }) {
  const category = ticket.subcategory
    ? `${CATEGORY_LABELS[ticket.category]} › ${ticket.subcategory}`
    : CATEGORY_LABELS[ticket.category]
  const updated = formatDaysAgo(new Date(ticket.updatedAt), now)

  return (
    <Card>
      <CardHeading
        kind="Chamado"
        reference={ticket.id}
        status={{ tone: STATUS_TONES[ticket.status], label: STATUS_LABELS[ticket.status] }}
        title={ticket.title}
        description={ticket.description}
      />
      <CardFields>
        <CardField label="Categoria">{category}</CardField>
        <CardField label="Prioridade">
          <StatusDot tone={PRIORITY_TONES[ticket.priority]} />
          {PRIORITY_LABELS[ticket.priority]}
        </CardField>
        <CardField label="Aberto em">{formatDateTime(new Date(ticket.createdAt))}</CardField>
        <CardField label="Última atualização">
          <span className={ticket.overdue ? 'text-warning-text' : undefined}>{updated}</span>
          {ticket.overdue && (
            <span className="text-ui font-normal text-ink-3">· prazo vencido</span>
          )}
        </CardField>
      </CardFields>
    </Card>
  )
}
