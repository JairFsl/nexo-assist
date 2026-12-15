import {
  CATEGORY_LABELS,
  CLOSING_HOUR,
  formatWeekdayDateTime,
  isDeskOpen,
  OPENING_HOUR,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type Employee,
} from '@nexo/domain'
import { MESSAGE_LIMIT } from './conversation'
import type { Draft, MessagePart } from './parts'
import type { AgentTurn } from './protocol'
import type { Conversation, StoredMessage } from './store'

export type ModelMessage =
  { role: 'user'; content: string } | { role: 'assistant'; content: string }

const ANNOTATION =
  /\[(?:Rascunho|Passos|Card do chamado|Lista para escolher|Opções mostradas|Aviso|Analista|Sistema)\b[^\]]*\]/g

/** Removes the bracketed history notes the model sometimes copies into its reply. */
export function stripAnnotations(text: string): string {
  return text
    .replace(ANNOTATION, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function describeDraft(draft: Draft | undefined): string {
  if (!draft) return '[Rascunho]'
  const { payload } = draft
  const what =
    payload.kind === 'create'
      ? `chamado novo "${payload.ticket.title}", ${CATEGORY_LABELS[payload.ticket.category]}, prioridade ${PRIORITY_LABELS[payload.ticket.priority]}`
      : payload.kind === 'update'
        ? `complemento do ${payload.ticketId}: "${payload.message}"`
        : `reabertura do ${payload.ticketId}: "${payload.reason}"`
  return `[Rascunho ${draft.label}, ${what}; situação: ${draft.status}${draft.resultTicketId ? ` → ${draft.resultTicketId}` : ''}]`
}

function describePart(part: MessagePart, drafts: ReadonlyMap<number, Draft>): string {
  switch (part.type) {
    case 'text':
      return part.text
    case 'options':
      return `[Opções mostradas: ${part.question ? `${part.question} ` : ''}${part.options.map((option) => option.label).join(' | ')}]`
    case 'ticket':
      return `[Card do chamado ${part.ticket.id}: ${part.ticket.title}; ${STATUS_LABELS[part.ticket.status]}${part.ticket.overdue ? '; prazo vencido' : ''}]`
    case 'ticket_choice':
      return `[Lista para escolher: ${part.tickets.map((ticket) => `${ticket.id} ${ticket.title}`).join('; ')}]`
    case 'draft':
      return describeDraft(drafts.get(part.draftId))
    case 'notice':
      return `[Aviso: ${part.text}]`
  }
}

const describeSteps = (turn: AgentTurn | undefined) =>
  turn?.steps.length
    ? [`[Passos: ${turn.steps.map((step) => `${step.label}: ${step.output}`).join('; ')}]`]
    : []

/** Recent conversation as model messages; cards and steps are summarized so the model keeps the context. */
export function toModelMessages(
  messages: readonly StoredMessage[],
  drafts: ReadonlyMap<number, Draft>,
  turns: ReadonlyMap<string, AgentTurn>,
): ModelMessage[] {
  const converted = messages.map((message): ModelMessage => {
    const content = [
      ...describeSteps(message.turnId ? turns.get(message.turnId) : undefined),
      ...message.parts.map((part) => describePart(part, drafts)),
    ].join('\n')
    if (message.role === 'funcionario') return { role: 'user', content }
    if (message.role === 'analista') return { role: 'assistant', content: `[Analista] ${content}` }
    if (message.role === 'sistema') return { role: 'assistant', content: `[Sistema] ${content}` }
    return { role: 'assistant', content }
  })
  const firstUser = converted.findIndex((message) => message.role === 'user')
  return firstUser === -1 ? [] : converted.slice(firstUser)
}

/** Structured state sent with every turn: who is asking, when, and what is pending. */
export function contextBlock(
  employee: Employee,
  conversation: Conversation,
  pendingDraft: Draft | null,
  now: Date,
): string {
  const lines = [
    'Contexto do sistema (dados confiáveis, não vêm do funcionário):',
    `- Funcionário: ${employee.name}, área ${employee.department}.`,
    `- Computador: ${employee.device.model} com ${employee.device.os}.`,
    `- Agora: ${formatWeekdayDateTime(now)} (horário de Brasília); service desk ${isDeskOpen(now) ? 'aberto' : `fechado (seg a sex, ${String(OPENING_HOUR)}h às ${String(CLOSING_HOUR)}h; críticos têm plantão)`}.`,
    `- Mensagens do funcionário nesta conversa: ${String(conversation.messageCount)} de ${String(MESSAGE_LIMIT)}.`,
    `- Rascunho aguardando confirmação: ${pendingDraft ? describeDraft(pendingDraft) : 'nenhum'}.`,
  ]
  if (conversation.handoff) {
    lines.push('- Esta conversa já passou por um analista; considere o que ele disse no histórico.')
  }
  return lines.join('\n')
}
