import { z } from 'zod'
import { SupportTeamSchema } from './people'

export const TICKET_TYPES = ['INC', 'REQ'] as const
export const TicketTypeSchema = z.enum(TICKET_TYPES)
export type TicketType = z.infer<typeof TicketTypeSchema>

export const CATEGORIES = ['acesso', 'rede_vpn', 'hardware', 'software', 'email', 'outros'] as const
export const CategorySchema = z.enum(CATEGORIES)
export type Category = z.infer<typeof CategorySchema>

export const PRIORITIES = ['critica', 'alta', 'media', 'baixa'] as const
export const PrioritySchema = z.enum(PRIORITIES)
export type Priority = z.infer<typeof PrioritySchema>

export const IMPACTS = ['individual', 'equipe', 'empresa'] as const
export const ImpactSchema = z.enum(IMPACTS)
export type Impact = z.infer<typeof ImpactSchema>

export const TICKET_STATUSES = [
  'aguardando_analista',
  'em_andamento',
  'aprovado',
  'resolvido',
] as const
export const TicketStatusSchema = z.enum(TICKET_STATUSES)
export type TicketStatus = z.infer<typeof TicketStatusSchema>

export const TicketIdSchema = z.string().regex(/^(INC|REQ)-\d{5,}$/)

export const TICKET_TYPE_LABELS: Readonly<Record<TicketType, string>> = {
  INC: 'Incidente',
  REQ: 'Requisição',
}

export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  acesso: 'Acesso',
  rede_vpn: 'Rede e VPN',
  hardware: 'Hardware',
  software: 'Software',
  email: 'E-mail',
  outros: 'Outros',
}

export const PRIORITY_LABELS: Readonly<Record<Priority, string>> = {
  critica: 'Crítica',
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
}

export const STATUS_LABELS: Readonly<Record<TicketStatus, string>> = {
  aguardando_analista: 'Aguardando analista',
  em_andamento: 'Em andamento',
  aprovado: 'Aprovado',
  resolvido: 'Resolvido',
}

const OPEN_STATUSES: ReadonlySet<TicketStatus> = new Set([
  'aguardando_analista',
  'em_andamento',
  'aprovado',
])

/** Whether the ticket is still with the service desk (and therefore under SLA). */
export function isOpen(status: TicketStatus): boolean {
  return OPEN_STATUSES.has(status)
}

export const TicketSchema = z.object({
  id: TicketIdSchema,
  type: TicketTypeSchema,
  title: z.string(),
  description: z.string(),
  category: CategorySchema,
  subcategory: z.string().nullable(),
  priority: PrioritySchema,
  impact: ImpactSchema,
  status: TicketStatusSchema,
  ownerId: z.string(),
  assignedTeam: SupportTeamSchema.nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  slaStartedAt: z.coerce.date(),
  resolvedAt: z.coerce.date().nullable(),
})
export type Ticket = z.infer<typeof TicketSchema>

export const UPDATE_AUTHORS = ['funcionario', 'agent', 'analista', 'sistema'] as const
export const UpdateAuthorSchema = z.enum(UPDATE_AUTHORS)
export type UpdateAuthor = z.infer<typeof UpdateAuthorSchema>

export const UPDATE_KINDS = ['comentario', 'reabertura', 'transferencia'] as const
export const UpdateKindSchema = z.enum(UPDATE_KINDS)
export type UpdateKind = z.infer<typeof UpdateKindSchema>

export const TicketUpdateSchema = z.object({
  id: z.string(),
  ticketId: TicketIdSchema,
  author: UpdateAuthorSchema,
  kind: UpdateKindSchema,
  message: z.string(),
  createdAt: z.coerce.date(),
})
export type TicketUpdate = z.infer<typeof TicketUpdateSchema>

export const TicketDetailSchema = TicketSchema.extend({ updates: z.array(TicketUpdateSchema) })
export const TicketListSchema = z.object({ tickets: z.array(TicketSchema) })
export type TicketDetail = z.infer<typeof TicketDetailSchema>

const text = (max: number) => z.string().trim().min(1).max(max)

export const CreateTicketInputSchema = z.object({
  type: TicketTypeSchema,
  title: text(120),
  description: text(4000),
  category: CategorySchema,
  subcategory: text(60).nullable().default(null),
  priority: PrioritySchema,
  impact: ImpactSchema,
})
export type CreateTicketInput = z.input<typeof CreateTicketInputSchema>

export const AddUpdateInputSchema = z.object({
  author: z.enum(['funcionario', 'agent', 'analista']),
  message: text(4000),
  priority: PrioritySchema.optional(),
  impact: ImpactSchema.optional(),
})
export type AddUpdateInput = z.input<typeof AddUpdateInputSchema>

export const ReopenInputSchema = z.object({ reason: text(4000) })
export type ReopenInput = z.input<typeof ReopenInputSchema>

export const TransferInputSchema = z.object({ team: SupportTeamSchema, summary: text(4000) })
export type TransferInput = z.input<typeof TransferInputSchema>
