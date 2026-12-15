import type { ToolExecutionContext } from '@mastra/core/tools'
import {
  canReopen,
  formatDateTime,
  formatDaysAgo,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TicketIdSchema,
  ticketSla,
  type Ticket,
  type TicketDetail,
} from '@nexo/domain'
import { TicketNotFoundError } from '@nexo/tickets-client'
import { TurnRecorder, type TurnContext } from '../turn'

export const CONFIDENCE_THRESHOLD = 0.5

const isTurnContext = (value: unknown): value is TurnContext =>
  typeof value === 'object' &&
  value !== null &&
  'recorder' in value &&
  value.recorder instanceof TurnRecorder

/** The current turn (employee from the session, services, recorder) carried by Mastra's request context. */
export function turnOf(context: ToolExecutionContext): TurnContext {
  const turn = context.requestContext?.get('turn')
  if (!isTurnContext(turn)) throw new Error('Ferramenta chamada fora de um turno do agent')
  return turn
}

/** Refusal shared by the tools that prepare a change, applied before anything is drafted. */
export function changeBlocked({ recorder }: TurnContext): string | null {
  const understanding = recorder.understanding
  if (understanding?.intent === 'fora_de_escopo') {
    recorder.rule('escopo')
    return 'Assunto fora de TI: não abra nem altere chamados; redirecione para a área certa.'
  }
  if (understanding && understanding.confidence < CONFIDENCE_THRESHOLD) {
    recorder.rule('confianca')
    return 'Sem segurança suficiente para alterar chamados: um analista vai assumir.'
  }
  if (recorder.handoff) return 'A conversa já foi transferida para um analista neste turno.'
  return null
}

/** Ticket number as the service expects it ("inc-20311 " → "INC-20311"), or null when malformed. */
export function normalizeTicketId(raw: string): string | null {
  const ticketId = raw.trim().toUpperCase()
  return TicketIdSchema.safeParse(ticketId).success ? ticketId : null
}

/** Looks up one of the employee's own tickets as a step; someone else's ticket is simply "not found". */
export function lookupOwnTicket({ reads, recorder }: TurnContext, tool: string, ticketId: string) {
  return recorder.step<TicketDetail | null>(
    { tool, label: `consultou o ${ticketId}`, input: ticketId },
    async (onRetry) => {
      try {
        const found = await reads.get(ticketId, onRetry)
        return { output: found.title, result: found }
      } catch (error) {
        if (!(error instanceof TicketNotFoundError)) throw error
        return {
          status: 'nao_encontrado' as const,
          output: 'não está entre os chamados do funcionário',
          rule: 'privacidade' as const,
          result: null,
        }
      }
    },
  )
}

/** SLA in words for the model and the decision steps, e.g. "vencido desde 18 out, 14:20". */
export function slaSummary(ticket: Ticket, now: Date): string {
  const sla = ticketSla(ticket, now)
  if (!sla) return canReopen(ticket, now) ? 'resolvido; ainda pode ser reaberto' : 'resolvido'
  const dueAt = formatDateTime(sla.dueAt)
  return sla.overdue
    ? `vencido desde ${dueAt} (prazo de ${sla.target})`
    : `próxima resposta até ${dueAt} (prazo de ${sla.target})`
}

/** What the model reads about a ticket: labels and desk-time dates. */
export function describeTicket(ticket: Ticket, now: Date) {
  return {
    numero: ticket.id,
    titulo: ticket.title,
    status: STATUS_LABELS[ticket.status],
    prioridade: PRIORITY_LABELS[ticket.priority],
    categoria: ticket.category,
    aberto_em: formatDateTime(ticket.createdAt),
    ultima_atualizacao: formatDaysAgo(ticket.updatedAt, now),
    prazo: slaSummary(ticket, now),
    pode_reabrir: canReopen(ticket, now),
  }
}
