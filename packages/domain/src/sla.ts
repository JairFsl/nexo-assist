import { addBusinessMinutes, BUSINESS_DAY_MINUTES, MINUTE_MS } from './business-time'
import { isOpen, type Priority, type Ticket } from './ticket'

interface SlaTarget {
  minutes: number
  businessTime: boolean
  label: string
}

export const SLA_TARGETS: Readonly<Record<Priority, SlaTarget>> = {
  critica: { minutes: 60, businessTime: false, label: '1 hora' },
  alta: { minutes: 4 * 60, businessTime: true, label: '4 horas úteis' },
  media: { minutes: 3 * BUSINESS_DAY_MINUTES, businessTime: true, label: '3 dias úteis' },
  baixa: { minutes: 5 * BUSINESS_DAY_MINUTES, businessTime: true, label: '5 dias úteis' },
}

/** Deadline for the next service desk response, counted from `from` (critical runs 24h). */
export function slaDeadline(priority: Priority, from: Date): Date {
  const target = SLA_TARGETS[priority]
  return target.businessTime
    ? addBusinessMinutes(from, target.minutes)
    : new Date(from.getTime() + target.minutes * MINUTE_MS)
}

export interface SlaStatus {
  dueAt: Date
  overdue: boolean
  target: string
}

/** SLA of an open ticket at `now`; null once it is resolved. */
export function ticketSla(
  ticket: Pick<Ticket, 'priority' | 'status' | 'slaStartedAt'>,
  now: Date,
): SlaStatus | null {
  if (!isOpen(ticket.status)) return null
  const dueAt = slaDeadline(ticket.priority, ticket.slaStartedAt)
  return {
    dueAt,
    overdue: now.getTime() > dueAt.getTime(),
    target: SLA_TARGETS[ticket.priority].label,
  }
}

/** Whether an open ticket is past its SLA at `now`. */
export const isOverdue = (
  ticket: Pick<Ticket, 'priority' | 'status' | 'slaStartedAt'>,
  now: Date,
): boolean => ticketSla(ticket, now)?.overdue ?? false
