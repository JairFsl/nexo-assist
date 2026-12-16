import { DAY_MS, type Analyst, type Ticket } from '@nexo/domain'
import type { TicketsClient } from '@nexo/tickets-client'
import type { ConversationEvent, ConversationState } from './conversation'
import type { Handoff } from './db/schema'
import type { AgentTurn } from './protocol'
import type { Conversation, ConversationStore, StoredMessage } from './store'
import { toViewMessages, type ViewMessage } from './view'

export const MAX_ANALYST_MESSAGE_LENGTH = 4000

export const CONSOLE_ERROR_CODES = [
  'conversa_inexistente',
  'acao_invalida',
  'mensagem_invalida',
  'conversa_de_outro_analista',
] as const
export type ConsoleErrorCode = (typeof CONSOLE_ERROR_CODES)[number]

/** An analyst action refused by the conversation's state or ownership. */
export class ConsoleError extends Error {
  constructor(readonly code: ConsoleErrorCode) {
    super(code)
    this.name = 'ConsoleError'
  }
}

export interface InboxItem {
  conversationId: string
  employeeId: string
  state: ConversationState
  analystId: string | null
  handoff: Handoff | null
  preview: { role: StoredMessage['role']; text: string; at: Date } | null
  updatedAt: Date
  online: boolean
  typing: boolean
  unread: number
  ticketIds: string[]
}

export interface AnalystConversation {
  item: InboxItem
  messages: ViewMessage[]
  turns: AgentTurn[]
  tickets: Ticket[] | null | 'nao_carregados'
}

export interface ConsoleOptions {
  store: ConversationStore
  tickets: TicketsClient
  now?: () => Date
}

const previewOf = (message: StoredMessage | null): InboxItem['preview'] => {
  if (!message) return null
  const text = message.parts
    .flatMap((part) => (part.type === 'text' || part.type === 'notice' ? [part.text] : []))
    .join(' ')
  return { role: message.role, text, at: message.createdAt }
}

const ONLINE_MS = 60_000
const TYPING_MS = 6_000

const recent = (at: Date | null, now: Date, windowMs: number) =>
  at !== null && now.getTime() - at.getTime() < windowMs

const toItem = (
  conversation: Conversation,
  last: StoredMessage | null,
  now: Date,
  unread: number,
  touched: readonly string[],
): InboxItem => ({
  conversationId: conversation.id,
  employeeId: conversation.employeeId,
  state: conversation.state,
  analystId: conversation.analystId,
  handoff: conversation.handoff,
  preview: previewOf(last),
  updatedAt: last?.createdAt ?? conversation.updatedAt,
  online: recent(conversation.employeeSeenAt, now, ONLINE_MS),
  typing: recent(conversation.employeeTypingAt, now, TYPING_MS),
  unread,
  ticketIds: [...new Set([...(conversation.handoff?.ticketIds ?? []), ...touched])],
})

/** The analyst side: inbox, conversation history with the employee's tickets, and assume / give back / close / reply. */
export function createAnalystConsole({ store, tickets, now = () => new Date() }: ConsoleOptions) {
  async function conversation(conversationId: string): Promise<Conversation> {
    const found = await store.get(conversationId)
    if (!found) throw new ConsoleError('conversa_inexistente')
    return found
  }

  async function system(conversationId: string, text: string) {
    await store.appendMessage(conversationId, {
      role: 'sistema',
      parts: [{ type: 'notice', tone: 'info', text }],
    })
  }

  async function move(
    analyst: Analyst,
    conversationId: string,
    from: readonly ConversationState[],
    event: ConversationEvent,
    note: string,
    patch: { analystId?: string | null } = {},
  ) {
    const current = await conversation(conversationId)
    if (!from.includes(current.state)) throw new ConsoleError('acao_invalida')
    if (current.state === 'com_analista' && current.analystId !== analyst.id) {
      throw new ConsoleError('conversa_de_outro_analista')
    }
    const owner = current.state === 'com_analista' ? analyst.id : undefined
    const moved = await store.transition(
      conversationId,
      current.state,
      event,
      'analista',
      patch,
      owner,
    )
    if (!moved) throw new ConsoleError('acao_invalida')
    await system(conversationId, note)
  }

  return {
    async inbox(): Promise<InboxItem[]> {
      const at = now()
      const rows = await store.inbox(new Date(at.getTime() - DAY_MS))
      const waiting = rows
        .filter(
          ({ conversation: row }) =>
            row.state === 'aguardando_atendente' || row.state === 'com_analista',
        )
        .map(({ conversation: row }) => row.id)
      const [unread, touched] = await Promise.all([
        store.unansweredCounts(waiting),
        store.ticketsTouched(rows.map(({ conversation: row }) => row.id)),
      ])
      return rows
        .map(({ conversation: row, last }) =>
          toItem(row, last, at, unread.get(row.id) ?? 0, touched.get(row.id) ?? []),
        )
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    },

    async open(
      conversationId: string,
      { includeTickets = true }: { includeTickets?: boolean } = {},
    ): Promise<AnalystConversation> {
      const row = await conversation(conversationId)
      const [stored, turns, employeeTickets] = await Promise.all([
        store.allMessages(conversationId),
        store.turns(conversationId),
        includeTickets
          ? tickets.listTickets(row.employeeId).catch(() => null)
          : ('nao_carregados' as const),
      ])
      const [unread, touched] = await Promise.all([
        store.unansweredCounts([conversationId]),
        store.ticketsTouched([conversationId]),
      ])
      return {
        item: toItem(
          row,
          stored.at(-1) ?? null,
          now(),
          unread.get(conversationId) ?? 0,
          touched.get(conversationId) ?? [],
        ),
        messages: await toViewMessages(store, stored),
        turns,
        tickets: employeeTickets,
      }
    },

    assume(analyst: Analyst, conversationId: string) {
      return move(
        analyst,
        conversationId,
        ['aguardando_atendente'],
        'assumir',
        `${analyst.name} assumiu · agent pausado`,
        { analystId: analyst.id },
      )
    },

    giveBack(analyst: Analyst, conversationId: string) {
      return move(
        analyst,
        conversationId,
        ['aguardando_atendente', 'com_analista'],
        'devolver',
        `${analyst.name} devolveu a conversa ao agent`,
        { analystId: null },
      )
    },

    close(analyst: Analyst, conversationId: string) {
      return move(
        analyst,
        conversationId,
        ['com_analista'],
        'encerrar',
        `${analyst.name} encerrou o atendimento`,
      )
    },

    async reply(analyst: Analyst, conversationId: string, rawText: string) {
      const text = rawText.trim()
      if (!text || text.length > MAX_ANALYST_MESSAGE_LENGTH) {
        throw new ConsoleError('mensagem_invalida')
      }
      const current = await conversation(conversationId)
      if (current.state !== 'com_analista') throw new ConsoleError('acao_invalida')
      if (current.analystId !== analyst.id) throw new ConsoleError('conversa_de_outro_analista')
      if (!(await store.claimForAnalyst(conversationId, analyst.id))) {
        throw new ConsoleError('conversa_de_outro_analista')
      }
      await store.appendMessage(conversationId, {
        role: 'analista',
        authorId: analyst.id,
        parts: [{ type: 'text', text }],
      })
      await store.event(conversationId, 'mensagem_do_analista', 'analista', {
        at: now().toISOString(),
      })
    },
  }
}

export type AnalystConsole = ReturnType<typeof createAnalystConsole>
