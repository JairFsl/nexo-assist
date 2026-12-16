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

const NOTE_NAMES = [
  'Rascunho',
  'Passos',
  'Card do chamado',
  'Lista para escolher',
  'Opções mostradas',
  'Aviso',
  'Analista',
  'Sistema',
] as const
const NOTE = String.raw`\[(?:${NOTE_NAMES.join('|')})\b[^\]]*\]`
const ANNOTATION = new RegExp(NOTE, 'g')
const WHOLE_NOTE = new RegExp(`^${NOTE}$`)
const MAX_NOTE_LENGTH = 600

const mayBeNote = (held: string) => {
  const after = held.slice(1)
  return (
    held.length <= MAX_NOTE_LENGTH &&
    NOTE_NAMES.some((name) => name.startsWith(after) || after.startsWith(name))
  )
}

/** Streaming counterpart of stripAnnotations: holds text from a "[" until it knows whether a history note starts there. */
export function createNoteFilter() {
  let held = ''
  return {
    push(delta: string): string {
      held += delta
      let out = ''
      while (held) {
        const open = held.indexOf('[')
        if (open === -1) {
          out += held
          held = ''
          break
        }
        out += held.slice(0, open)
        held = held.slice(open)
        const close = held.indexOf(']')
        if (close === -1) {
          if (mayBeNote(held)) break
          out += '['
          held = held.slice(1)
          continue
        }
        const candidate = held.slice(0, close + 1)
        if (!WHOLE_NOTE.test(candidate)) out += candidate
        held = held.slice(close + 1)
      }
      return out
    },
    flush(): string {
      const rest = held
      held = ''
      return rest
    },
  }
}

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

const STEP_NOTES_TURNS = 3
const STEP_NOTE_LENGTH = 300

const describeSteps = (turn: AgentTurn | undefined) => {
  if (!turn?.steps.length) return []
  const note = turn.steps.map((step) => `${step.label}: ${step.output}`).join('; ')
  const short = note.length > STEP_NOTE_LENGTH ? `${note.slice(0, STEP_NOTE_LENGTH)}…` : note
  return [`[Passos: ${short}]`]
}

/** Recent conversation as model messages; cards and steps are summarized so the model keeps the context. */
export function toModelMessages(
  messages: readonly StoredMessage[],
  drafts: ReadonlyMap<number, Draft>,
  turns: ReadonlyMap<string, AgentTurn>,
): ModelMessage[] {
  const withSteps = new Set(
    messages
      .filter((message) => message.turnId !== null)
      .slice(-STEP_NOTES_TURNS)
      .map((message) => message.id),
  )
  const converted = messages.map((message): ModelMessage => {
    const turn = message.turnId && withSteps.has(message.id) ? turns.get(message.turnId) : undefined
    const content = [
      ...describeSteps(turn),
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

/** Puts the turn's context in the last employee message, so instructions, tools and older history stay a cacheable prefix. */
export function withContext(messages: readonly ModelMessage[], context: string): ModelMessage[] {
  const last = messages.findLastIndex((message) => message.role === 'user')
  if (last === -1) return [{ role: 'user', content: context }]
  return messages.map((message, index) =>
    index === last
      ? { role: 'user', content: `${context}\n\nMensagem do funcionário:\n${message.content}` }
      : message,
  )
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
    pendingDraft
      ? `- Rascunho aguardando confirmação: ${describeDraft(pendingDraft)}. Informação nova sobre ele exige montar o rascunho de novo.`
      : '- Rascunho aguardando confirmação: nenhum.',
  ]
  if (conversation.handoff) {
    lines.push('- Esta conversa já passou por um analista; considere o que ele disse no histórico.')
  }
  return lines.join('\n')
}
