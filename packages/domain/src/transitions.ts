import { z } from 'zod'
import { canReopen } from './reopen'
import {
  isOpen,
  type AddUpdateInputSchema,
  type ReopenInputSchema,
  type Ticket,
  type TicketUpdate,
  type TransferInputSchema,
} from './ticket'

export const TICKET_CONFLICT_CODES = ['ticket_resolved', 'reopen_not_allowed'] as const
export const TicketConflictCodeSchema = z.enum(TICKET_CONFLICT_CODES)
export type TicketConflictCode = z.infer<typeof TicketConflictCodeSchema>

export interface TicketChange {
  set: Partial<
    Pick<
      Ticket,
      | 'status'
      | 'priority'
      | 'impact'
      | 'assignedTeam'
      | 'updatedAt'
      | 'slaStartedAt'
      | 'resolvedAt'
    >
  >
  update: Pick<TicketUpdate, 'author' | 'kind' | 'message'>
}

export type Transition =
  { ok: true; change: TicketChange } | { ok: false; code: TicketConflictCode }

const accept = (change: TicketChange): Transition => ({ ok: true, change })
const reject = (code: TicketConflictCode): Transition => ({ ok: false, code })

/** Adds information to an open ticket; a service desk reply or a new priority restarts the SLA. */
export function planUpdate(
  ticket: Pick<Ticket, 'status' | 'priority'>,
  { author, message, priority, impact }: z.output<typeof AddUpdateInputSchema>,
  at: Date,
): Transition {
  if (!isOpen(ticket.status)) return reject('ticket_resolved')
  const restartsSla =
    author === 'analista' || (priority !== undefined && priority !== ticket.priority)
  return accept({
    set: {
      updatedAt: at,
      ...(priority && { priority }),
      ...(impact && { impact }),
      ...(restartsSla && { slaStartedAt: at }),
    },
    update: { author, kind: 'comentario', message },
  })
}

/** Reopens a ticket resolved within the 7-day window, starting a new SLA cycle. */
export function planReopen(
  ticket: Pick<Ticket, 'status' | 'resolvedAt'>,
  { reason }: z.output<typeof ReopenInputSchema>,
  at: Date,
): Transition {
  if (!canReopen(ticket, at)) return reject('reopen_not_allowed')
  return accept({
    set: { status: 'aguardando_analista', resolvedAt: null, updatedAt: at, slaStartedAt: at },
    update: { author: 'funcionario', kind: 'reabertura', message: reason },
  })
}

/** Hands an open ticket to another team; work in progress goes back to the new team's queue. */
export function planTransfer(
  ticket: Pick<Ticket, 'status'>,
  { team, summary }: z.output<typeof TransferInputSchema>,
  at: Date,
): Transition {
  if (!isOpen(ticket.status)) return reject('ticket_resolved')
  return accept({
    set: {
      assignedTeam: team,
      updatedAt: at,
      ...(ticket.status === 'em_andamento' && { status: 'aguardando_analista' as const }),
    },
    update: { author: 'agent', kind: 'transferencia', message: summary },
  })
}
