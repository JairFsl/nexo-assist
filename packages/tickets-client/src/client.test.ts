import { describe, expect, it } from 'vitest'
import { createTicketsClient, type TicketsClientOptions } from './client'
import {
  TicketConflictError,
  TicketNotFoundError,
  TicketRequestError,
  TicketResponseError,
  TicketServiceUnavailableError,
} from './errors'

const ticketJson = {
  id: 'INC-20311',
  type: 'INC',
  title: 'Notebook lento após atualização do Windows',
  description: 'Lentidão geral.',
  category: 'hardware',
  subcategory: 'Notebook',
  priority: 'media',
  impact: 'individual',
  status: 'aguardando_analista',
  ownerId: 'ana.souza',
  assignedTeam: null,
  createdAt: '2026-10-15T17:20:00.000Z',
  updatedAt: '2026-10-15T17:20:00.000Z',
  slaStartedAt: '2026-10-15T17:20:00.000Z',
  resolvedAt: null,
}

type Reply = Response | Error

function stubClient(replies: Reply[], options: Partial<TicketsClientOptions> = {}) {
  const calls: { url: string; init: RequestInit }[] = []
  const waits: number[] = []
  const client = createTicketsClient({
    baseUrl: 'http://tickets.test',
    token: 'secret-token',
    random: () => 0.5,
    sleep: (ms) => Promise.resolve(waits.push(ms)),
    fetch: (url, init) => {
      calls.push({ url: url.href, init })
      const reply = replies.shift()
      if (!reply) throw new Error('no reply left')
      return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply)
    },
    ...options,
  })
  return { client, calls, waits }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers })

describe('createTicketsClient', () => {
  it('sends the service token and parses dates', async () => {
    const { client, calls } = stubClient([json({ tickets: [ticketJson] })])
    const [ticket] = await client.listTickets('ana.souza')
    expect(ticket?.createdAt).toEqual(new Date('2026-10-15T17:20:00.000Z'))
    expect(calls[0]?.url).toBe('http://tickets.test/employees/ana.souza/tickets')
    expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe('Bearer secret-token')
  })

  it('retries transient failures and keeps the same idempotency key', async () => {
    const { client, calls, waits } = stubClient([
      json({ error: 'service_unavailable' }, 503),
      new TypeError('fetch failed', { cause: new Error('ECONNREFUSED') }),
      json(ticketJson, 201),
    ])
    const ticket = await client.createTicket(
      'ana.souza',
      {
        type: 'INC',
        title: 'x',
        description: 'y',
        category: 'hardware',
        priority: 'media',
        impact: 'individual',
      },
      { idempotencyKey: 'draft-381' },
    )
    expect(ticket.id).toBe('INC-20311')
    expect(calls.map((call) => new Headers(call.init.headers).get('idempotency-key'))).toEqual([
      'draft-381',
      'draft-381',
      'draft-381',
    ])
    expect(waits).toEqual([187.5, 375])
  })

  it('retries after a timeout and reports each retry', async () => {
    const timeout = new DOMException('The operation timed out.', 'TimeoutError')
    const { client, calls } = stubClient([timeout, json({ tickets: [] })])
    const retries: number[] = []
    await expect(
      client.listTickets('ana.souza', { onRetry: (attempt) => retries.push(attempt) }),
    ).resolves.toEqual([])
    expect(calls).toHaveLength(2)
    expect(retries).toEqual([1])
  })

  it('waits at least the Retry-After of an outage, capped by the maximum delay', async () => {
    const { client, waits } = stubClient([
      json({ error: 'service_unavailable' }, 503, { 'retry-after': '1' }),
      json({ error: 'service_unavailable' }, 503, { 'retry-after': '30' }),
      json({ tickets: [] }),
    ])
    await client.listTickets('ana.souza')
    expect(waits).toEqual([1000, 2000])
  })

  it('gives up with a typed error after the last attempt', async () => {
    const { client, calls } = stubClient(
      Array.from({ length: 3 }, () => json({ error: 'service_unavailable' }, 503)),
      { maxAttempts: 3 },
    )
    const error = await client.listTickets('ana.souza').catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(TicketServiceUnavailableError)
    expect(error).toMatchObject({ attempts: 3 })
    expect(calls).toHaveLength(3)
  })

  it('maps 404 to TicketNotFoundError without retrying', async () => {
    const { client, calls } = stubClient([json({ error: 'ticket_not_found' }, 404)])
    await expect(client.getTicket('ana.souza', 'INC-20150')).rejects.toBeInstanceOf(
      TicketNotFoundError,
    )
    expect(calls).toHaveLength(1)
  })

  it('maps business-rule conflicts to TicketConflictError', async () => {
    const { client } = stubClient([json({ error: 'reopen_not_allowed' }, 409)])
    await expect(
      client.reopenTicket('bruno.tavares', 'INC-20044', { reason: 'r' }, { idempotencyKey: 'k' }),
    ).rejects.toMatchObject({ code: 'reopen_not_allowed', ticketId: 'INC-20044' })
  })

  it('does not retry invalid requests', async () => {
    const { client, calls } = stubClient([json({ error: 'invalid_request' }, 400)])
    const error = await client
      .addUpdate(
        'ana.souza',
        'INC-20311',
        { author: 'agent', message: '' },
        { idempotencyKey: 'k' },
      )
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(TicketRequestError)
    expect(error).not.toBeInstanceOf(TicketConflictError)
    expect(calls).toHaveLength(1)
  })

  it('does not retry a TypeError that is not a network failure (e.g. invalid header)', async () => {
    const { client, calls } = stubClient([new TypeError('Invalid header value')])
    await expect(client.listTickets('ana.souza')).rejects.toBeInstanceOf(TypeError)
    expect(calls).toHaveLength(1)
  })

  it('keeps the path prefix of the base URL', async () => {
    const { client, calls } = stubClient([json({ tickets: [] })], {
      baseUrl: 'http://gateway.test/legacy-tickets',
    })
    await client.listTickets('ana.souza')
    expect(calls[0]?.url).toBe('http://gateway.test/legacy-tickets/employees/ana.souza/tickets')
  })

  it('reports a response outside the contract as TicketResponseError', async () => {
    const { client } = stubClient([json({ ...ticketJson, status: 'cancelado' })])
    await expect(client.getTicket('ana.souza', 'INC-20311')).rejects.toBeInstanceOf(
      TicketResponseError,
    )
  })

  it('fails immediately, without retrying, on an invalid base URL', async () => {
    const { client, calls } = stubClient([], { baseUrl: 'not-a-url' })
    await expect(client.listTickets('ana.souza')).rejects.toBeInstanceOf(TypeError)
    expect(calls).toHaveLength(0)
  })

  it('encodes path segments', async () => {
    const { client, calls } = stubClient([json({ error: 'ticket_not_found' }, 404)])
    await client.getTicket('ana.souza', '../carla').catch(() => undefined)
    expect(calls[0]?.url).toBe('http://tickets.test/employees/ana.souza/tickets/..%2Fcarla')
  })
})
