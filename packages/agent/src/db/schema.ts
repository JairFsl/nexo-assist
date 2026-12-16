import type { SupportTeam } from '@nexo/domain'
import { sql } from 'drizzle-orm'
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { CONVERSATION_STATES, type HandoffReason } from '../conversation'
import { DRAFT_STATUSES, type DraftPayload, type MessagePart } from '../parts'
import { ACTIONS, INTENTS, TURN_STATUSES, TURN_TRIGGERS, type RuleId, type Step } from '../protocol'

const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' })

export const ACTORS = ['funcionario', 'agent', 'analista', 'sistema'] as const
export type Actor = (typeof ACTORS)[number]

export const MESSAGE_SOURCES = ['texto', 'opcao', 'selecao'] as const
export type MessageSource = (typeof MESSAGE_SOURCES)[number]

export interface Handoff {
  reason: HandoffReason
  team: SupportTeam
  summary: string
  ticketIds: string[]
  confidence: number | null
  requestedAt: string
  respondBy: string
}

export const conversations = sqliteTable(
  'conversations',
  {
    id: text('id').primaryKey(),
    employeeId: text('employee_id').notNull(),
    state: text('state', { enum: CONVERSATION_STATES }).notNull(),
    messageCount: integer('message_count').notNull().default(0),
    handoff: text('handoff', { mode: 'json' }).$type<Handoff>(),
    analystId: text('analyst_id'),
    busyUntil: timestamp('busy_until'),
    turnLock: text('turn_lock'),
    employeeSeenAt: timestamp('employee_seen_at'),
    employeeTypingAt: timestamp('employee_typing_at'),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
    closedAt: timestamp('closed_at'),
  },
  (table) => [
    index('conversations_employee_idx').on(table.employeeId, table.createdAt),
    uniqueIndex('conversations_one_open_idx')
      .on(table.employeeId)
      .where(sql`${table.state} <> 'encerrada'`),
  ],
)

export const messages = sqliteTable(
  'messages',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ACTORS }).notNull(),
    authorId: text('author_id'),
    source: text('source', { enum: MESSAGE_SOURCES }),
    parts: text('parts', { mode: 'json' }).$type<MessagePart[]>().notNull(),
    turnId: text('turn_id'),
    createdAt: timestamp('created_at').notNull(),
  },
  (table) => [index('messages_conversation_idx').on(table.conversationId, table.id)],
)

export const agentTurns = sqliteTable(
  'agent_turns',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    trigger: text('trigger', { enum: TURN_TRIGGERS }).notNull(),
    intent: text('intent', { enum: INTENTS }).notNull(),
    understanding: text('understanding').notNull(),
    action: text('action', { enum: ACTIONS }).notNull(),
    confidence: real('confidence'),
    rationale: text('rationale').notNull(),
    rules: text('rules', { mode: 'json' }).$type<RuleId[]>().notNull(),
    steps: text('steps', { mode: 'json' }).$type<Step[]>().notNull(),
    model: text('model'),
    inputTokens: integer('input_tokens').notNull(),
    cachedInputTokens: integer('cached_input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull(),
    costUsd: real('cost_usd'),
    latencyMs: integer('latency_ms').notNull(),
    status: text('status', { enum: TURN_STATUSES }).notNull(),
    createdAt: timestamp('created_at').notNull(),
  },
  (table) => [index('agent_turns_conversation_idx').on(table.conversationId, table.createdAt)],
)

export const conversationEvents = sqliteTable(
  'conversation_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    actor: text('actor', { enum: ACTORS }).notNull(),
    data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at').notNull(),
  },
  (table) => [index('conversation_events_conversation_idx').on(table.conversationId, table.id)],
)

export const drafts = sqliteTable(
  'drafts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    status: text('status', { enum: DRAFT_STATUSES }).notNull(),
    payload: text('payload', { mode: 'json' }).$type<DraftPayload>().notNull(),
    resultTicketId: text('result_ticket_id'),
    createdAt: timestamp('created_at').notNull(),
    decidedAt: timestamp('decided_at'),
  },
  (table) => [index('drafts_conversation_idx').on(table.conversationId, table.status)],
)

export const clientHits = sqliteTable(
  'client_hits',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    client: text('client').notNull(),
    createdAt: timestamp('created_at').notNull(),
  },
  (table) => [index('client_hits_client_idx').on(table.client, table.createdAt)],
)
