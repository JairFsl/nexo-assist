import { setTimeout as delay } from 'node:timers/promises'
import {
  TicketConflictCodeSchema,
  TicketDetailSchema,
  TicketListSchema,
  TicketSchema,
  type AddUpdateInput,
  type CreateTicketInput,
  type ReopenInput,
  type TransferInput,
} from '@nexo/domain'
import { z } from 'zod'
import {
  TicketConflictError,
  TicketNotFoundError,
  TicketRequestError,
  TicketResponseError,
  TicketServiceUnavailableError,
} from './errors'

export interface TicketsClientOptions {
  baseUrl: string
  token: string
  timeoutMs?: number
  maxAttempts?: number
  baseDelayMs?: number
  maxDelayMs?: number
  fetch?: (url: URL, init: RequestInit) => Promise<Response>
  sleep?: (ms: number) => Promise<unknown>
  random?: () => number
}

export interface RequestOptions {
  onRetry?: (attempt: number, error: unknown) => void
}

export interface WriteOptions extends RequestOptions {
  idempotencyKey: string
}

interface TicketActionInputs {
  updates: AddUpdateInput
  reopen: ReopenInput
  transfer: TransferInput
}

interface SendOptions extends RequestOptions {
  ticketId?: string
  body?: unknown
  idempotencyKey?: string
}

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504])
const ErrorBodySchema = z.object({ error: z.string() }).partial()

class RetryableResponse extends Error {
  constructor(
    status: number,
    readonly retryAfterMs: number,
  ) {
    super(`HTTP ${status}`)
  }
}

/** Typed client for the ticket service: timeout, retries with backoff and jitter, typed errors. */
export function createTicketsClient({
  baseUrl,
  token,
  timeoutMs = 3000,
  maxAttempts = 5,
  baseDelayMs = 250,
  maxDelayMs = 2000,
  fetch: fetchImpl = fetch,
  sleep = delay,
  random = Math.random,
}: TicketsClientOptions) {
  const serviceRoot = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`

  const backoff = (attempt: number, retryAfterMs: number) => {
    const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1))
    const jittered = exponential / 2 + random() * (exponential / 2)
    return Math.max(jittered, Math.min(retryAfterMs, maxDelayMs))
  }

  async function failure(response: Response, ticketId: string | undefined): Promise<Error> {
    if (RETRYABLE_STATUS.has(response.status)) {
      await response.body?.cancel()
      const retryAfterMs = Number(response.headers.get('retry-after') ?? 0) * 1000 || 0
      return new RetryableResponse(response.status, retryAfterMs)
    }
    const payload: unknown = await response.json().catch(() => null)
    const code = ErrorBodySchema.safeParse(payload).data?.error
    const conflict = TicketConflictCodeSchema.safeParse(code)
    if (ticketId && response.status === 404) return new TicketNotFoundError(ticketId)
    if (ticketId && response.status === 409 && conflict.success) {
      return new TicketConflictError(ticketId, conflict.data)
    }
    return new TicketRequestError(response.status, payload)
  }

  async function send<T>(
    schema: z.ZodType<T>,
    path: string,
    { ticketId, body, idempotencyKey, onRetry }: SendOptions = {},
  ): Promise<T> {
    const url = new URL(path, serviceRoot)
    const payload = body === undefined ? null : JSON.stringify(body)
    const headers: Record<string, string> = { authorization: `Bearer ${token}` }
    if (payload !== null) headers['content-type'] = 'application/json'
    if (idempotencyKey) headers['idempotency-key'] = idempotencyKey
    const init = { method: payload === null ? 'GET' : 'POST', headers, body: payload }

    let lastError: unknown
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
        if (!response.ok) throw await failure(response, ticketId)
        const parsed = schema.safeParse(await response.json())
        if (!parsed.success) throw new TicketResponseError(response.status, parsed.error)
        return parsed.data
      } catch (error) {
        if (!isTransient(error)) throw error
        lastError = error
      }
      if (attempt < maxAttempts) {
        onRetry?.(attempt, lastError)
        const retryAfterMs = lastError instanceof RetryableResponse ? lastError.retryAfterMs : 0
        await sleep(backoff(attempt, retryAfterMs))
      }
    }
    throw new TicketServiceUnavailableError(maxAttempts, { cause: lastError })
  }

  const tickets = (employeeId: string) => `employees/${encodeURIComponent(employeeId)}/tickets`
  const ticket = (employeeId: string, ticketId: string) =>
    `${tickets(employeeId)}/${encodeURIComponent(ticketId)}`

  const ticketAction =
    <A extends keyof TicketActionInputs>(action: A) =>
    (employeeId: string, ticketId: string, input: TicketActionInputs[A], options: WriteOptions) =>
      send(TicketDetailSchema, `${ticket(employeeId, ticketId)}/${action}`, {
        ...options,
        ticketId,
        body: input,
      })

  return {
    async listTickets(employeeId: string, options?: RequestOptions) {
      return (await send(TicketListSchema, tickets(employeeId), options)).tickets
    },
    getTicket(employeeId: string, ticketId: string, options?: RequestOptions) {
      return send(TicketDetailSchema, ticket(employeeId, ticketId), { ...options, ticketId })
    },
    createTicket(employeeId: string, input: CreateTicketInput, options: WriteOptions) {
      return send(TicketSchema, tickets(employeeId), { ...options, body: input })
    },
    addUpdate: ticketAction('updates'),
    reopenTicket: ticketAction('reopen'),
    transferTicket: ticketAction('transfer'),
  }
}

export type TicketsClient = ReturnType<typeof createTicketsClient>

function isTransient(error: unknown): boolean {
  if (error instanceof RetryableResponse) return true
  if (!(error instanceof Error)) return false
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return true
  return error instanceof TypeError && error.cause !== undefined
}
