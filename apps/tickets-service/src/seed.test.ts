import { canReopen, HOUR_MS, isDeskWeekend, isOpen, MINUTE_MS, ticketSla } from '@nexo/domain'
import { describe, expect, it } from 'vitest'
import { buildSeed } from './seed'

const WEEK_START = new Date('2026-10-19T03:00:00Z')
const everyHourOfAWeek = Array.from(
  { length: 7 * 24 },
  (_, hour) => new Date(WEEK_START.getTime() + hour * HOUR_MS + 17 * MINUTE_MS),
)

describe('buildSeed', () => {
  it.each(everyHourOfAWeek.map((now) => [now.toISOString(), now] as const))(
    'keeps every scenario true when seeded at %s',
    (_, now) => {
      const { tickets, updates } = buildSeed(now)
      const byId = new Map(tickets.map((ticket) => [ticket.id, ticket]))
      const get = (id: string) => {
        const ticket = byId.get(id)
        if (!ticket) throw new Error(`missing ${id}`)
        return ticket
      }

      expect(ticketSla(get('INC-20311'), now)?.overdue).toBe(true)
      for (const ticket of tickets.filter((t) => isOpen(t.status) && t.id !== 'INC-20311')) {
        expect(ticketSla(ticket, now)?.overdue, ticket.id).toBe(false)
      }
      expect(canReopen(get('INC-19877'), now)).toBe(true)
      expect(canReopen(get('INC-20150'), now)).toBe(true)
      expect(canReopen(get('INC-20044'), now)).toBe(false)

      const deskActivity = [
        ...tickets.flatMap((t) => (t.id === 'INC-20519' ? [] : [t.createdAt, t.resolvedAt])),
        ...updates.map((update) => update.createdAt),
      ].filter((date) => date !== null)
      for (const date of deskActivity) {
        expect(date.getTime()).toBeLessThan(now.getTime())
        expect(isDeskWeekend(date)).toBe(false)
      }
    },
  )

  it('gives Ana three open and two resolved tickets, as in the prototype', () => {
    const ana = buildSeed(WEEK_START).tickets.filter((ticket) => ticket.ownerId === 'ana.souza')
    expect(ana.filter((ticket) => isOpen(ticket.status))).toHaveLength(3)
    expect(ana.filter((ticket) => ticket.status === 'resolvido')).toHaveLength(2)
  })
})
