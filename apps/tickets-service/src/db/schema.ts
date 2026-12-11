import {
  CATEGORIES,
  IMPACTS,
  PRIORITIES,
  SUPPORT_TEAMS,
  TICKET_STATUSES,
  TICKET_TYPES,
  UPDATE_AUTHORS,
  UPDATE_KINDS,
} from '@nexo/domain'
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' })

export const tickets = sqliteTable(
  'tickets',
  {
    id: text('id').primaryKey(),
    type: text('type', { enum: TICKET_TYPES }).notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category', { enum: CATEGORIES }).notNull(),
    subcategory: text('subcategory'),
    priority: text('priority', { enum: PRIORITIES }).notNull(),
    impact: text('impact', { enum: IMPACTS }).notNull(),
    status: text('status', { enum: TICKET_STATUSES }).notNull(),
    ownerId: text('owner_id').notNull(),
    assignedTeam: text('assigned_team', { enum: SUPPORT_TEAMS }),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
    slaStartedAt: timestamp('sla_started_at').notNull(),
    resolvedAt: timestamp('resolved_at'),
  },
  (table) => [index('tickets_owner_idx').on(table.ownerId, table.createdAt)],
)

export const ticketUpdates = sqliteTable(
  'ticket_updates',
  {
    id: text('id').primaryKey(),
    ticketId: text('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'cascade' }),
    author: text('author', { enum: UPDATE_AUTHORS }).notNull(),
    kind: text('kind', { enum: UPDATE_KINDS }).notNull(),
    message: text('message').notNull(),
    createdAt: timestamp('created_at').notNull(),
  },
  (table) => [index('ticket_updates_ticket_idx').on(table.ticketId, table.createdAt)],
)

export const ticketSequences = sqliteTable('ticket_sequences', {
  type: text('type', { enum: TICKET_TYPES }).primaryKey(),
  lastNumber: integer('last_number').notNull(),
})

export const idempotencyRecords = sqliteTable(
  'idempotency_records',
  {
    key: text('key').primaryKey(),
    fingerprint: text('fingerprint').notNull(),
    status: integer('status').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at').notNull(),
  },
  (table) => [index('idempotency_records_created_idx').on(table.createdAt)],
)
