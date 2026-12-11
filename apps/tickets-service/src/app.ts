import { zValidator } from '@hono/zod-validator'
import {
  AddUpdateInputSchema,
  CreateTicketInputSchema,
  ReopenInputSchema,
  TransferInputSchema,
} from '@nexo/domain'
import { Hono, type Context } from 'hono'
import { bearerAuth } from 'hono/bearer-auth'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { chaos, NO_CHAOS, type ChaosDeps, type ChaosOptions } from './chaos'
import {
  IdempotencyConflictError,
  TicketError,
  type Idempotency,
  type StoredResponse,
  type TicketStore,
} from './store'

export interface AppOptions {
  store: TicketStore
  token: string
  chaos?: ChaosOptions
  chaosDeps?: ChaosDeps
}

const IdempotencyHeaderSchema = z.object({ 'idempotency-key': z.string().min(8).max(200) })

const json = <T extends z.ZodType>(schema: T) =>
  zValidator('json', schema, (result, c) =>
    result.success
      ? undefined
      : c.json({ error: 'invalid_request', issues: z.flattenError(result.error) }, 400),
  )

const idempotencyHeader = zValidator('header', IdempotencyHeaderSchema, (result, c) =>
  result.success ? undefined : c.json({ error: 'idempotency_key_required' }, 400),
)

function idempotencyFor(c: Context, input: unknown): Idempotency {
  const employeeId = c.req.param('employeeId') ?? ''
  return {
    key: `${employeeId}:${c.req.header('idempotency-key') ?? ''}`,
    request: `${c.req.method} ${c.req.path} ${JSON.stringify(input)}`,
  }
}

function reply(c: Context, { status, body, replayed }: StoredResponse & { replayed: boolean }) {
  return c.json(body, status, replayed ? { 'Idempotent-Replayed': 'true' } : {})
}

const TICKETS = '/employees/:employeeId/tickets'
const TICKET = `${TICKETS}/:ticketId`

/** HTTP API of the simulated legacy ticket system; employee scope lives in the path. */
export function createApp({ store, token, chaos: chaosOptions = NO_CHAOS, chaosDeps }: AppOptions) {
  const app = new Hono()

  app.get('/health', (c) => c.json({ status: 'ok' }))

  app.use('/employees/*', bearerAuth({ token }), chaos(chaosOptions, chaosDeps))

  app.get(TICKETS, async (c) => c.json({ tickets: await store.list(c.req.param('employeeId')) }))

  app.get(TICKET, async (c) => {
    const ticket = await store.get(c.req.param('employeeId'), c.req.param('ticketId'))
    return ticket ? c.json(ticket) : c.json({ error: 'ticket_not_found' }, 404)
  })

  app.post(TICKETS, idempotencyHeader, json(CreateTicketInputSchema), async (c) => {
    const input = c.req.valid('json')
    return reply(c, await store.create(c.req.param('employeeId'), input, idempotencyFor(c, input)))
  })

  app.post(`${TICKET}/updates`, idempotencyHeader, json(AddUpdateInputSchema), async (c) => {
    const { employeeId, ticketId } = c.req.param()
    const input = c.req.valid('json')
    return reply(c, await store.addUpdate(employeeId, ticketId, input, idempotencyFor(c, input)))
  })

  app.post(`${TICKET}/reopen`, idempotencyHeader, json(ReopenInputSchema), async (c) => {
    const { employeeId, ticketId } = c.req.param()
    const input = c.req.valid('json')
    return reply(c, await store.reopen(employeeId, ticketId, input, idempotencyFor(c, input)))
  })

  app.post(`${TICKET}/transfer`, idempotencyHeader, json(TransferInputSchema), async (c) => {
    const { employeeId, ticketId } = c.req.param()
    const input = c.req.valid('json')
    return reply(c, await store.transfer(employeeId, ticketId, input, idempotencyFor(c, input)))
  })

  app.onError((error, c) => {
    if (error instanceof TicketError) {
      return c.json({ error: error.code }, error.code === 'ticket_not_found' ? 404 : 409)
    }
    if (error instanceof IdempotencyConflictError) return c.json({ error: error.message }, 422)
    if (error instanceof HTTPException) {
      return error.status === 400 ? c.json({ error: 'invalid_request' }, 400) : error.getResponse()
    }
    console.error(error)
    return c.json({ error: 'internal_error' }, 500)
  })

  return app
}
