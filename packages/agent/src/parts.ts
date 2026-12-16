import {
  canReopen,
  CategorySchema,
  CreateTicketInputSchema,
  PrioritySchema,
  TicketIdSchema,
  TicketStatusSchema,
  TicketTypeSchema,
  ticketSla,
  type Ticket,
} from '@nexo/domain'
import { z } from 'zod'

export const TicketCardSchema = z.object({
  id: TicketIdSchema,
  type: TicketTypeSchema,
  title: z.string(),
  description: z.string(),
  category: CategorySchema,
  subcategory: z.string().nullable(),
  priority: PrioritySchema,
  status: TicketStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  dueAt: z.iso.datetime().nullable(),
  overdue: z.boolean(),
  slaTarget: z.string().nullable(),
  reopenable: z.boolean(),
})
export type TicketCard = z.infer<typeof TicketCardSchema>

/** Snapshot of a ticket as the employee saw it, with its SLA at that moment. */
export function toTicketCard(ticket: Ticket, now: Date): TicketCard {
  const sla = ticketSla(ticket, now)
  return {
    id: ticket.id,
    type: ticket.type,
    title: ticket.title,
    description: ticket.description,
    category: ticket.category,
    subcategory: ticket.subcategory,
    priority: ticket.priority,
    status: ticket.status,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    dueAt: sla?.dueAt.toISOString() ?? null,
    overdue: sla?.overdue ?? false,
    slaTarget: sla?.target ?? null,
    reopenable: canReopen(ticket, now),
  }
}

export const OPTION_ACTIONS = ['reply', 'transfer', 'dismiss'] as const

export const OptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  action: z.enum(OPTION_ACTIONS),
  message: z.string().optional(),
})
export type Option = z.infer<typeof OptionSchema>

export const TicketChoiceItemSchema = TicketCardSchema.pick({
  id: true,
  title: true,
  status: true,
  createdAt: true,
  overdue: true,
})

export const MessagePartSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({
    type: z.literal('options'),
    question: z.string().nullable(),
    options: z.array(OptionSchema),
  }),
  z.object({ type: z.literal('ticket'), ticket: TicketCardSchema }),
  z.object({ type: z.literal('ticket_choice'), tickets: z.array(TicketChoiceItemSchema) }),
  z.object({ type: z.literal('draft'), draftId: z.number().int() }),
  z.object({
    type: z.literal('notice'),
    tone: z.enum(['info', 'error']),
    text: z.string(),
  }),
])
export type MessagePart = z.infer<typeof MessagePartSchema>
export type PartOf<T extends MessagePart['type']> = Extract<MessagePart, { type: T }>

/** Parts of one type from a message, e.g. its options or ticket cards. */
export function partsOfType<P extends { type: string }, T extends P['type']>(
  parts: readonly P[],
  type: T,
): Extract<P, { type: T }>[] {
  return parts.filter((part): part is Extract<P, { type: T }> => part.type === type)
}

/** The fixed offer shown with an overdue ticket (Annex A: overdue tickets go to an analyst). */
export function overdueOffer(ticketId: string): PartOf<'options'> {
  return {
    type: 'options',
    question: null,
    options: [
      { id: 'analista', label: 'Falar com um analista', action: 'transfer' },
      {
        id: 'complementar',
        label: 'Adicionar informação',
        action: 'reply',
        message: `Quero adicionar uma informação ao ${ticketId}`,
      },
      { id: 'dispensar', label: 'Não, obrigado', action: 'dismiss' },
    ],
  }
}

export const DRAFT_STATUSES = [
  'pendente',
  'confirmado',
  'cancelado',
  'substituido',
  'expirado',
] as const
export const DraftStatusSchema = z.enum(DRAFT_STATUSES)
export type DraftStatus = z.infer<typeof DraftStatusSchema>

export const DraftPayloadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('create'),
    ticket: CreateTicketInputSchema,
    priorityReason: z.string(),
    dueAt: z.iso.datetime(),
    slaTarget: z.string(),
  }),
  z.object({
    kind: z.literal('update'),
    ticketId: TicketIdSchema,
    ticketTitle: z.string(),
    message: z.string(),
  }),
  z.object({
    kind: z.literal('reopen'),
    ticketId: TicketIdSchema,
    ticketTitle: z.string(),
    reason: z.string(),
  }),
])
export type DraftPayload = z.infer<typeof DraftPayloadSchema>
export type DraftKind = DraftPayload['kind']

const editable = z.string().trim().min(5).max(800)

export const DraftEditSchema = z.object({
  title: z.string().trim().min(5).max(120).optional(),
  text: editable.optional(),
})
export type DraftEdit = z.infer<typeof DraftEditSchema>

/** Applies an employee edit to a draft: title and description of a new ticket, or the text of an update or reopening. */
export function editDraftPayload(payload: DraftPayload, { title, text }: DraftEdit): DraftPayload {
  if (payload.kind === 'create') {
    return {
      ...payload,
      ticket: {
        ...payload.ticket,
        ...(title && { title }),
        ...(text && { description: text }),
      },
    }
  }
  if (!text) return payload
  return payload.kind === 'update' ? { ...payload, message: text } : { ...payload, reason: text }
}

export interface Draft {
  id: number
  label: string
  status: DraftStatus
  payload: DraftPayload
  resultTicketId: string | null
}

/** Display label of a draft, e.g. "D-381". */
export const draftLabel = (id: number) => `D-${String(id)}`
