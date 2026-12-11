import { createHash, randomUUID } from 'node:crypto'
import {
  DAY_MS,
  planReopen,
  planTransfer,
  planUpdate,
  type AddUpdateInputSchema,
  type CreateTicketInputSchema,
  type ReopenInputSchema,
  type Ticket,
  type TicketConflictCode,
  type TicketDetail,
  type TicketUpdate,
  type Transition,
  type TransferInputSchema,
} from '@nexo/domain'
import { and, asc, desc, eq, lt, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Database } from './db/client'
import { idempotencyRecords, tickets, ticketSequences, ticketUpdates } from './db/schema'

const IDEMPOTENCY_TTL_MS = DAY_MS

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
type Executor = Database | Transaction

export class TicketError extends Error {
  constructor(readonly code: 'ticket_not_found' | TicketConflictCode) {
    super(code)
  }
}

export class IdempotencyConflictError extends Error {
  constructor() {
    super('idempotency_key_reused')
  }
}

export interface StoredResponse {
  status: 200 | 201
  body: unknown
}

export interface Idempotency {
  key: string
  request: string
}

/** Ticket persistence; every read and write is scoped to the ticket owner. */
export function createTicketStore(db: Database, now: () => Date = () => new Date()) {
  let writeQueue: Promise<unknown> = Promise.resolve()

  async function findTicket(executor: Executor, ownerId: string, ticketId: string) {
    const [ticket] = await executor
      .select()
      .from(tickets)
      .where(and(eq(tickets.id, ticketId), eq(tickets.ownerId, ownerId)))
    return ticket ?? null
  }

  async function detail(executor: Executor, ticket: Ticket): Promise<TicketDetail> {
    const updates: TicketUpdate[] = await executor
      .select()
      .from(ticketUpdates)
      .where(eq(ticketUpdates.ticketId, ticket.id))
      .orderBy(asc(ticketUpdates.createdAt))
    return { ...ticket, updates }
  }

  async function nextTicketId(tx: Transaction, type: Ticket['type']) {
    const [sequence] = await tx
      .insert(ticketSequences)
      .values({ type, lastNumber: type === 'INC' ? 20000 : 10000 })
      .onConflictDoUpdate({
        target: ticketSequences.type,
        set: { lastNumber: sql`${ticketSequences.lastNumber} + 1` },
      })
      .returning({ lastNumber: ticketSequences.lastNumber })
    return `${type}-${String(sequence?.lastNumber)}`
  }

  async function mutate(
    { key, request }: Idempotency,
    operation: (tx: Transaction) => Promise<StoredResponse>,
  ): Promise<StoredResponse & { replayed: boolean }> {
    const fingerprint = createHash('sha256').update(request).digest('hex')
    const run = () =>
      db.transaction(async (tx) => {
        await tx
          .delete(idempotencyRecords)
          .where(lt(idempotencyRecords.createdAt, new Date(now().getTime() - IDEMPOTENCY_TTL_MS)))
        const [record] = await tx
          .select()
          .from(idempotencyRecords)
          .where(eq(idempotencyRecords.key, key))
        if (record) {
          if (record.fingerprint !== fingerprint) throw new IdempotencyConflictError()
          return {
            status: record.status as StoredResponse['status'],
            body: JSON.parse(record.body) as unknown,
            replayed: true,
          }
        }
        const response = await operation(tx)
        await tx.insert(idempotencyRecords).values({
          key,
          fingerprint,
          status: response.status,
          body: JSON.stringify(response.body),
          createdAt: now(),
        })
        return { ...response, replayed: false }
      })

    const result = writeQueue.then(run, run)
    writeQueue = result.catch(() => undefined)
    return result
  }

  function transition(
    ownerId: string,
    ticketId: string,
    idempotency: Idempotency,
    plan: (ticket: Ticket, at: Date) => Transition,
  ) {
    return mutate(idempotency, async (tx) => {
      const ticket = await findTicket(tx, ownerId, ticketId)
      if (!ticket) throw new TicketError('ticket_not_found')
      const at = now()
      const result = plan(ticket, at)
      if (!result.ok) throw new TicketError(result.code)
      const { set, update } = result.change
      await tx
        .insert(ticketUpdates)
        .values({ id: randomUUID(), ticketId, createdAt: at, ...update })
      const [updated] = await tx
        .update(tickets)
        .set(set)
        .where(eq(tickets.id, ticketId))
        .returning()
      return { status: 200, body: await detail(tx, updated ?? ticket) }
    })
  }

  return {
    async list(ownerId: string): Promise<Ticket[]> {
      return db
        .select()
        .from(tickets)
        .where(eq(tickets.ownerId, ownerId))
        .orderBy(desc(tickets.createdAt))
    },

    async get(ownerId: string, ticketId: string): Promise<TicketDetail | null> {
      const ticket = await findTicket(db, ownerId, ticketId)
      return ticket ? detail(db, ticket) : null
    },

    create(
      ownerId: string,
      input: z.output<typeof CreateTicketInputSchema>,
      idempotency: Idempotency,
    ) {
      return mutate(idempotency, async (tx) => {
        const at = now()
        const [ticket] = await tx
          .insert(tickets)
          .values({
            ...input,
            id: await nextTicketId(tx, input.type),
            status: 'aguardando_analista',
            ownerId,
            assignedTeam: null,
            createdAt: at,
            updatedAt: at,
            slaStartedAt: at,
            resolvedAt: null,
          })
          .returning()
        return { status: 201, body: ticket }
      })
    },

    addUpdate(
      ownerId: string,
      ticketId: string,
      input: z.output<typeof AddUpdateInputSchema>,
      idempotency: Idempotency,
    ) {
      return transition(ownerId, ticketId, idempotency, (ticket, at) =>
        planUpdate(ticket, input, at),
      )
    },

    reopen(
      ownerId: string,
      ticketId: string,
      input: z.output<typeof ReopenInputSchema>,
      idempotency: Idempotency,
    ) {
      return transition(ownerId, ticketId, idempotency, (ticket, at) =>
        planReopen(ticket, input, at),
      )
    },

    transfer(
      ownerId: string,
      ticketId: string,
      input: z.output<typeof TransferInputSchema>,
      idempotency: Idempotency,
    ) {
      return transition(ownerId, ticketId, idempotency, (ticket, at) =>
        planTransfer(ticket, input, at),
      )
    },
  }
}

export type TicketStore = ReturnType<typeof createTicketStore>
