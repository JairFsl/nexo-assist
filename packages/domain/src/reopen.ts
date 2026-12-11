import { DAY_MS } from './business-time'
import type { Ticket } from './ticket'

export const REOPEN_WINDOW_DAYS = 7

/** Whether a resolved ticket is still inside the 7-day window to be reopened. */
export function canReopen(ticket: Pick<Ticket, 'status' | 'resolvedAt'>, now: Date): boolean {
  if (ticket.status !== 'resolvido' || ticket.resolvedAt === null) return false
  return now.getTime() - ticket.resolvedAt.getTime() <= REOPEN_WINDOW_DAYS * DAY_MS
}
