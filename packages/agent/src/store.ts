import { randomUUID } from 'node:crypto'
import { and, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm'
import {
  MESSAGE_LIMIT,
  nextState,
  type ConversationEvent,
  type ConversationState,
} from './conversation'
import type { Database } from './db/client'
import {
  agentTurns,
  conversationEvents,
  conversations,
  drafts,
  messages,
  type Actor,
  type Handoff,
  type MessageSource,
} from './db/schema'
import {
  draftLabel,
  type Draft,
  type DraftPayload,
  type DraftStatus,
  type MessagePart,
} from './parts'
import type { AgentTurn } from './protocol'

export type Conversation = typeof conversations.$inferSelect
export type StoredMessage = typeof messages.$inferSelect

export interface NewMessage {
  role: Actor
  parts: MessagePart[]
  authorId?: string | null
  source?: MessageSource | null
  turnId?: string | null
}

export interface TurnLock {
  conversation: Conversation
  token: string
}

export interface TransitionPatch {
  handoff?: Handoff | null
  analystId?: string | null
}

const TURN_LOCK_MS = 90_000

const toDraft = (row: typeof drafts.$inferSelect): Draft => ({
  id: row.id,
  label: draftLabel(row.id),
  status: row.status,
  payload: row.payload,
  resultTicketId: row.resultTicketId,
})

const toTurn = ({
  model,
  inputTokens,
  outputTokens,
  costUsd,
  latencyMs,
  ...turn
}: typeof agentTurns.$inferSelect): AgentTurn => ({
  ...turn,
  usage: { model, inputTokens, outputTokens, costUsd, latencyMs },
})

/** Persistence of conversations, messages, decision records, events and drafts. */
export function createConversationStore(db: Database, now: () => Date = () => new Date()) {
  async function latest(employeeId: string): Promise<Conversation | null> {
    const [row] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.employeeId, employeeId))
      .orderBy(sql`${conversations.state} = 'encerrada'`, desc(conversations.createdAt))
      .limit(1)
    return row ?? null
  }

  async function create(employeeId: string): Promise<Conversation> {
    const at = now()
    const [row] = await db
      .insert(conversations)
      .values({ id: randomUUID(), employeeId, state: 'agent', createdAt: at, updatedAt: at })
      .onConflictDoNothing()
      .returning()
    if (row) await event(row.id, 'criada', 'funcionario', {})
    const open = row ?? (await latest(employeeId))
    if (!open) throw new Error('conversation insert returned nothing')
    return open
  }

  async function get(conversationId: string): Promise<Conversation | null> {
    const [row] = await db.select().from(conversations).where(eq(conversations.id, conversationId))
    return row ?? null
  }

  async function event(
    conversationId: string,
    type: string,
    actor: Actor,
    data: Record<string, unknown>,
  ) {
    await db
      .insert(conversationEvents)
      .values({ conversationId, type, actor, data, createdAt: now() })
  }

  return {
    create,
    get,
    event,

    async current(employeeId: string): Promise<Conversation> {
      return (await latest(employeeId)) ?? create(employeeId)
    },

    async countMessage(conversationId: string): Promise<boolean> {
      const updated = await db
        .update(conversations)
        .set({ messageCount: sql`${conversations.messageCount} + 1`, updatedAt: now() })
        .where(
          and(eq(conversations.id, conversationId), lt(conversations.messageCount, MESSAGE_LIMIT)),
        )
        .returning({ id: conversations.id })
      return updated.length > 0
    },

    async acquireTurn(employeeId: string): Promise<TurnLock | null> {
      const at = now()
      const token = randomUUID()
      const [conversation] = await db
        .update(conversations)
        .set({ busyUntil: new Date(at.getTime() + TURN_LOCK_MS), turnLock: token })
        .where(
          and(
            eq(conversations.employeeId, employeeId),
            eq(conversations.state, 'agent'),
            or(isNull(conversations.busyUntil), lt(conversations.busyUntil, at)),
          ),
        )
        .returning()
      return conversation ? { conversation, token } : null
    },

    async releaseTurn({ conversation, token }: TurnLock) {
      await db
        .update(conversations)
        .set({ busyUntil: null, turnLock: null })
        .where(and(eq(conversations.id, conversation.id), eq(conversations.turnLock, token)))
    },

    async setHandoffTickets(conversationId: string, handoff: Handoff) {
      await db.update(conversations).set({ handoff }).where(eq(conversations.id, conversationId))
    },

    async transition(
      conversationId: string,
      from: ConversationState,
      eventName: ConversationEvent,
      actor: Actor,
      patch: TransitionPatch = {},
    ): Promise<Conversation | null> {
      const to = nextState(from, eventName)
      if (!to) return null
      const at = now()
      const [row] = await db
        .update(conversations)
        .set({ ...patch, state: to, updatedAt: at, ...(to === 'encerrada' && { closedAt: at }) })
        .where(and(eq(conversations.id, conversationId), eq(conversations.state, from)))
        .returning()
      if (!row) return null
      await event(conversationId, eventName, actor, { from, to })
      if (to !== 'agent') await expireDrafts(conversationId)
      return row
    },

    async appendMessage(conversationId: string, message: NewMessage): Promise<StoredMessage> {
      const [row] = await db
        .insert(messages)
        .values({ conversationId, createdAt: now(), ...message })
        .returning()
      if (!row) throw new Error('message insert returned nothing')
      return row
    },

    async recentMessages(conversationId: string, limit: number): Promise<StoredMessage[]> {
      const rows = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(desc(messages.id))
        .limit(limit)
      return rows.reverse()
    },

    async allMessages(conversationId: string): Promise<StoredMessage[]> {
      return db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(messages.id)
    },

    async saveTurn({ usage, ...turn }: AgentTurn) {
      await db.insert(agentTurns).values({ ...turn, ...usage })
    },

    async turns(conversationId: string): Promise<AgentTurn[]> {
      const rows = await db
        .select()
        .from(agentTurns)
        .where(eq(agentTurns.conversationId, conversationId))
        .orderBy(agentTurns.createdAt)
      return rows.map(toTurn)
    },

    async recentUnderstandings(conversationId: string, limit: number): Promise<string[]> {
      const rows = await db
        .select({ understanding: agentTurns.understanding })
        .from(agentTurns)
        .where(
          and(
            eq(agentTurns.conversationId, conversationId),
            inArray(agentTurns.trigger, ['mensagem', 'opcao', 'selecao']),
          ),
        )
        .orderBy(desc(agentTurns.createdAt))
        .limit(limit)
      return rows.map((row) => row.understanding).reverse()
    },

    async turnsById(ids: readonly string[]): Promise<Map<string, AgentTurn>> {
      if (ids.length === 0) return new Map()
      const rows = await db
        .select()
        .from(agentTurns)
        .where(inArray(agentTurns.id, [...ids]))
      return new Map(rows.map((row) => [row.id, toTurn(row)]))
    },

    async createDraft(conversationId: string, payload: DraftPayload): Promise<Draft> {
      return db.transaction(async (tx) => {
        await tx
          .update(drafts)
          .set({ status: 'substituido', decidedAt: now() })
          .where(and(eq(drafts.conversationId, conversationId), eq(drafts.status, 'pendente')))
        const [row] = await tx
          .insert(drafts)
          .values({ conversationId, status: 'pendente', payload, createdAt: now() })
          .returning()
        if (!row) throw new Error('draft insert returned nothing')
        return toDraft(row)
      })
    },

    async drafts(ids: readonly number[]): Promise<Draft[]> {
      if (ids.length === 0) return []
      const rows = await db
        .select()
        .from(drafts)
        .where(inArray(drafts.id, [...ids]))
      return rows.map(toDraft)
    },

    async draft(conversationId: string, draftId: number): Promise<Draft | null> {
      const [row] = await db
        .select()
        .from(drafts)
        .where(and(eq(drafts.id, draftId), eq(drafts.conversationId, conversationId)))
      return row ? toDraft(row) : null
    },

    async pendingDraft(conversationId: string): Promise<Draft | null> {
      const [row] = await db
        .select()
        .from(drafts)
        .where(and(eq(drafts.conversationId, conversationId), eq(drafts.status, 'pendente')))
        .orderBy(desc(drafts.id))
        .limit(1)
      return row ? toDraft(row) : null
    },

    async setDraftStatus(
      draftId: number,
      from: readonly DraftStatus[],
      to: DraftStatus,
      resultTicketId: string | null = null,
    ): Promise<boolean> {
      const decided = to !== 'pendente'
      const updated = await db
        .update(drafts)
        .set({ status: to, resultTicketId, decidedAt: decided ? now() : null })
        .where(and(eq(drafts.id, draftId), inArray(drafts.status, [...from])))
        .returning({ id: drafts.id })
      return updated.length > 0
    },
  }

  async function expireDrafts(conversationId: string) {
    await db
      .update(drafts)
      .set({ status: 'expirado', decidedAt: now() })
      .where(and(eq(drafts.conversationId, conversationId), eq(drafts.status, 'pendente')))
  }
}

export type ConversationStore = ReturnType<typeof createConversationStore>
