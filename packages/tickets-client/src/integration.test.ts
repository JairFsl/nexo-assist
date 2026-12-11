import {
  createTestService,
  NO_CHAOS,
  NOW,
  TEST_TOKEN,
  VPN_TICKET,
} from '@nexo/tickets-service/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { createTicketsClient } from './client'
import { TicketConflictError, TicketNotFoundError, TicketServiceUnavailableError } from './errors'

let service: Awaited<ReturnType<typeof createTestService>> | undefined

afterEach(() => {
  service?.close()
})

function clientFor(app: Awaited<ReturnType<typeof createTestService>>['app']) {
  return createTicketsClient({
    baseUrl: 'http://tickets.test',
    token: TEST_TOKEN,
    sleep: () => Promise.resolve(),
    fetch: (url, init) => Promise.resolve(app.request(url.href, init)),
  })
}

describe('client ↔ service', () => {
  it('recovers from transient failures without duplicating the ticket', async () => {
    const fates = [0, 1, 0, 1, 1]
    service = await createTestService({
      chaos: { ...NO_CHAOS, failureRate: 0.5, lostResponseRate: 0.5 },
      chaosDeps: { random: () => fates.shift() ?? 1 },
    })
    const client = clientFor(service.app)

    const ticket = await client.createTicket('ana.souza', VPN_TICKET, {
      idempotencyKey: 'draft-381',
    })

    expect(ticket.id).toBe('INC-20520')
    const tickets = await client.listTickets('ana.souza')
    expect(tickets.filter((t) => t.title === VPN_TICKET.title)).toHaveLength(1)
  })

  it('reports the service as unavailable during a long outage', async () => {
    service = await createTestService({
      chaos: { ...NO_CHAOS, outageEverySeconds: 600, outageDurationSeconds: 60 },
      chaosDeps: { now: () => 0 },
    })
    await expect(clientFor(service.app).listTickets('ana.souza')).rejects.toBeInstanceOf(
      TicketServiceUnavailableError,
    )
  })

  it("keeps another employee's ticket private", async () => {
    service = await createTestService()
    await expect(clientFor(service.app).getTicket('ana.souza', 'INC-20150')).rejects.toBeInstanceOf(
      TicketNotFoundError,
    )
  })

  it('applies the 7-day reopen window', async () => {
    service = await createTestService()
    const client = clientFor(service.app)
    const reopened = await client.reopenTicket(
      'carla.mendes',
      'INC-20150',
      { reason: 'Bloqueou de novo.' },
      { idempotencyKey: 'reopen-20150' },
    )
    expect(reopened).toMatchObject({ status: 'aguardando_analista', slaStartedAt: NOW })
    await expect(
      client.reopenTicket(
        'bruno.tavares',
        'INC-20044',
        { reason: 'Parou de novo.' },
        { idempotencyKey: 'reopen-20044' },
      ),
    ).rejects.toBeInstanceOf(TicketConflictError)
  })
})
