import { TicketListSchema } from '@nexo/domain'
import { afterEach, describe, expect, it } from 'vitest'
import { NO_CHAOS, outageSecondsLeft } from './chaos'
import { createTestService } from './test-utils'

const newTicket = {
  type: 'INC',
  title: 'Mouse sem fio parou',
  description: 'O mouse sem fio parou de funcionar.',
  category: 'hardware',
  priority: 'media',
  impact: 'individual',
}

let service: Awaited<ReturnType<typeof createTestService>> | undefined

afterEach(() => {
  service?.close()
})

const countTickets = async () => {
  const response = await service?.request('/employees/ana.souza/tickets')
  return TicketListSchema.parse(await response?.json()).tickets.length
}

describe('outageSecondsLeft', () => {
  const options = { ...NO_CHAOS, outageEverySeconds: 120, outageDurationSeconds: 5 }

  it('is down for the first seconds of each window', () => {
    expect(outageSecondsLeft(options, 240_000)).toBe(5)
    expect(outageSecondsLeft(options, 243_500)).toBe(2)
  })

  it('is up for the rest of the window', () => {
    expect(outageSecondsLeft(options, 245_000)).toBe(0)
    expect(outageSecondsLeft(options, 359_000)).toBe(0)
  })

  it('never fails when disabled', () => {
    expect(outageSecondsLeft(NO_CHAOS, 0)).toBe(0)
  })
})

describe('chaos middleware', () => {
  it('answers 503 with Retry-After during an outage', async () => {
    service = await createTestService({
      chaos: { ...NO_CHAOS, outageEverySeconds: 60, outageDurationSeconds: 5 },
      chaosDeps: { now: () => 61_000 },
    })
    const response = await service.request('/employees/ana.souza/tickets')
    expect(response.status).toBe(503)
    expect(response.headers.get('retry-after')).toBe('4')
  })

  it('fails before touching the data on a random failure', async () => {
    let fail = true
    service = await createTestService({
      chaos: { ...NO_CHAOS, failureRate: 0.5 },
      chaosDeps: { random: () => (fail ? 0 : 1) },
    })
    const response = await service.request('/employees/ana.souza/tickets', {
      json: newTicket,
      key: 'chaos-key-1',
    })
    expect(response.status).toBe(503)
    fail = false
    expect(await countTickets()).toBe(5)
  })

  it('can lose the response of a committed write; the retry replays it without duplicating', async () => {
    let loseResponse = true
    service = await createTestService({
      chaos: { ...NO_CHAOS, lostResponseRate: 0.5 },
      chaosDeps: { random: () => (loseResponse ? 0 : 1) },
    })
    const lost = await service.request('/employees/ana.souza/tickets', {
      json: newTicket,
      key: 'chaos-key-2',
    })
    expect(lost.status).toBe(504)

    loseResponse = false
    const retried = await service.request('/employees/ana.souza/tickets', {
      json: newTicket,
      key: 'chaos-key-2',
    })
    expect(retried.status).toBe(201)
    expect(retried.headers.get('idempotent-replayed')).toBe('true')
    expect(await countTickets()).toBe(6)
  })

  it('adds latency before answering', async () => {
    const waits: number[] = []
    service = await createTestService({
      chaos: { ...NO_CHAOS, latencyMs: 200 },
      chaosDeps: { random: () => 0.5, wait: (ms) => Promise.resolve(waits.push(ms)) },
    })
    await service.request('/employees/ana.souza/tickets')
    expect(waits).toEqual([200])
  })
})
