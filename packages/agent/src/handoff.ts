import type { SupportTeam } from '@nexo/domain'
import { TicketConflictError, TicketNotFoundError } from '@nexo/tickets-client'
import { HANDOFF_REASON_LABELS, type HandoffReason } from './conversation'
import type { Handoff } from './db/schema'
import type { TurnContext } from './turn'

const TEAM_BY_REASON: Readonly<Record<HandoffReason, SupportTeam>> = {
  pedido_do_funcionario: 'Suporte N1',
  baixa_confianca: 'Suporte N1',
  caso_critico: 'Suporte N2',
  chamado_vencido: 'Suporte N2',
}

export type HandoffContext = Pick<
  TurnContext,
  'store' | 'tickets' | 'recorder' | 'conversation' | 'now'
>

export interface HandoffRequest {
  reason: HandoffReason
  summary: string
  ticketIds: readonly string[]
  confidence?: number | null
  actor: 'funcionario' | 'agent'
}

/** Moves the conversation to the analyst queue and carries the case summary to the tickets involved. */
export async function handOff(
  { store, tickets, recorder, conversation, now }: HandoffContext,
  { reason, summary, ticketIds, confidence = null, actor }: HandoffRequest,
): Promise<Handoff | null> {
  if (recorder.closed) return null
  const team = TEAM_BY_REASON[reason]
  const requestedAt = now.toISOString()
  const handoff: Handoff = { reason, team, summary, ticketIds: [], confidence, requestedAt }
  const moved = await store.transition(conversation.id, 'agent', 'transferir', actor, { handoff })
  if (!moved) return null

  const transferred = await Promise.all(
    ticketIds.map((ticketId) =>
      recorder.step(
        { tool: 'transferir_para_analista', label: `transferiu o ${ticketId}`, input: team },
        async (onRetry) => {
          try {
            await tickets.transferTicket(
              conversation.employeeId,
              ticketId,
              { team, summary },
              { idempotencyKey: `handoff-${conversation.id}-${requestedAt}-${ticketId}`, onRetry },
            )
            return {
              output: `resumo anexado ao chamado, fila ${team}`,
              rule: 'transferencia' as const,
              result: true,
            }
          } catch (error) {
            if (error instanceof TicketNotFoundError) {
              return {
                status: 'nao_encontrado' as const,
                output: 'chamado não encontrado entre os seus',
                rule: 'privacidade' as const,
                result: false,
              }
            }
            if (error instanceof TicketConflictError) {
              return {
                status: 'bloqueado' as const,
                output: 'chamado já resolvido; segue só a conversa',
                result: false,
              }
            }
            throw error
          }
        },
      ),
    ),
  )
  handoff.ticketIds = ticketIds.filter((_, index) => transferred[index] === true)
  if (handoff.ticketIds.length) await store.setHandoffTickets(conversation.id, handoff)
  recorder.note(
    {
      tool: 'transferir_para_analista',
      label: 'chamou um analista',
      input: HANDOFF_REASON_LABELS[reason],
    },
    {
      output: `conversa na fila do ${team}; o agent fica em silêncio até ser liberado`,
      rule: reason === 'baixa_confianca' ? 'confianca' : 'transferencia',
    },
  )
  recorder.handoff = handoff
  return handoff
}
