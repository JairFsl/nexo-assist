import { z } from 'zod'

export const MESSAGE_LIMIT = 30
export const LIMIT_REACHED_MESSAGE = 'Limite atingido, inicie uma nova sessão!'

export const CONVERSATION_STATES = [
  'agent',
  'aguardando_atendente',
  'com_analista',
  'encerrada',
] as const
export const ConversationStateSchema = z.enum(CONVERSATION_STATES)
export type ConversationState = z.infer<typeof ConversationStateSchema>

export const CONVERSATION_EVENTS = ['transferir', 'assumir', 'devolver', 'encerrar'] as const
export type ConversationEvent = (typeof CONVERSATION_EVENTS)[number]

const TRANSITIONS: Readonly<
  Record<ConversationState, Partial<Record<ConversationEvent, ConversationState>>>
> = {
  agent: { transferir: 'aguardando_atendente', encerrar: 'encerrada' },
  aguardando_atendente: { assumir: 'com_analista', devolver: 'agent' },
  com_analista: { devolver: 'agent', encerrar: 'encerrada' },
  encerrada: {},
}

/** Next state of a conversation after `event`, or null when the event is not allowed there. */
export function nextState(
  state: ConversationState,
  event: ConversationEvent,
): ConversationState | null {
  return TRANSITIONS[state][event] ?? null
}

/** Only a conversation with the agent may call the LLM; with an analyst the agent stays silent. */
export const agentCanAnswer = (state: ConversationState) => state === 'agent'

export const HANDOFF_REASONS = [
  'pedido_do_funcionario',
  'caso_critico',
  'chamado_vencido',
  'baixa_confianca',
] as const
export const HandoffReasonSchema = z.enum(HANDOFF_REASONS)
export type HandoffReason = z.infer<typeof HandoffReasonSchema>

export const HANDOFF_REASON_LABELS: Readonly<Record<HandoffReason, string>> = {
  pedido_do_funcionario: 'O funcionário pediu um analista',
  caso_critico: 'Caso crítico',
  chamado_vencido: 'Chamado com prazo vencido',
  baixa_confianca: 'O agent não teve segurança para decidir',
}
