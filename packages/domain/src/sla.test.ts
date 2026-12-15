import { describe, expect, it } from 'vitest'
import { addBusinessMinutes, isDeskOpen } from './business-time'
import { isOverdue, slaDeadline, ticketSla } from './sla'

const desk = (localTime: string) => new Date(`${localTime}:00-03:00`)

describe('addBusinessMinutes', () => {
  it('adds within the same working day', () => {
    expect(addBusinessMinutes(desk('2026-10-21T09:43'), 240)).toEqual(desk('2026-10-21T13:43'))
  })

  it('ends exactly at closing time without rolling over', () => {
    expect(addBusinessMinutes(desk('2026-10-21T14:00'), 240)).toEqual(desk('2026-10-21T18:00'))
  })

  it('rolls the remainder into the next morning', () => {
    expect(addBusinessMinutes(desk('2026-10-21T16:00'), 240)).toEqual(desk('2026-10-22T10:00'))
  })

  it('jumps from Friday afternoon to Monday', () => {
    expect(addBusinessMinutes(desk('2026-10-23T17:00'), 240)).toEqual(desk('2026-10-26T11:00'))
  })

  it('starts counting at opening time when created before 8h', () => {
    expect(addBusinessMinutes(desk('2026-10-21T06:30'), 60)).toEqual(desk('2026-10-21T09:00'))
  })

  it('starts counting next business morning when created after 18h', () => {
    expect(addBusinessMinutes(desk('2026-10-21T19:15'), 60)).toEqual(desk('2026-10-22T09:00'))
  })

  it('starts counting on Monday when created on the weekend', () => {
    expect(addBusinessMinutes(desk('2026-10-24T11:00'), 30)).toEqual(desk('2026-10-26T08:30'))
  })

  it('does not depend on the server time zone (desk clock is UTC-3)', () => {
    expect(addBusinessMinutes(new Date('2026-10-21T12:43:00Z'), 240).toISOString()).toBe(
      '2026-10-21T16:43:00.000Z',
    )
  })
})

describe('slaDeadline', () => {
  it('gives critical tickets one calendar hour, even at night (24h on-call)', () => {
    expect(slaDeadline('critica', desk('2026-10-24T23:30'))).toEqual(desk('2026-10-25T00:30'))
  })

  it('gives high priority 4 business hours', () => {
    expect(slaDeadline('alta', desk('2026-10-21T09:43'))).toEqual(desk('2026-10-21T13:43'))
  })

  it('gives medium priority 3 business days, skipping the weekend', () => {
    expect(slaDeadline('media', desk('2026-10-16T14:20'))).toEqual(desk('2026-10-21T14:20'))
  })

  it('gives low priority 5 business days', () => {
    expect(slaDeadline('baixa', desk('2026-10-21T10:00'))).toEqual(desk('2026-10-28T10:00'))
  })
})

describe('ticketSla', () => {
  const ticket = {
    priority: 'media',
    status: 'aguardando_analista',
    slaStartedAt: desk('2026-10-16T14:20'),
  } as const

  it('is on time until the deadline', () => {
    expect(ticketSla(ticket, desk('2026-10-21T14:20'))).toEqual({
      dueAt: desk('2026-10-21T14:20'),
      overdue: false,
      target: '3 dias úteis',
    })
  })

  it('is overdue right after the deadline', () => {
    expect(ticketSla(ticket, desk('2026-10-21T14:21'))?.overdue).toBe(true)
  })

  it('does not apply to resolved tickets', () => {
    expect(ticketSla({ ...ticket, status: 'resolvido' }, desk('2026-11-30T10:00'))).toBeNull()
  })
})

describe('isDeskOpen and isOverdue', () => {
  it.each([
    ['2026-10-21T07:59', false],
    ['2026-10-21T08:00', true],
    ['2026-10-21T17:59', true],
    ['2026-10-21T18:00', false],
    ['2026-10-24T10:00', false],
  ])('%s → aberto %s', (time, open) => {
    expect(isDeskOpen(desk(time))).toBe(open)
  })

  it('flags open tickets past the SLA only', () => {
    const ticket = {
      priority: 'alta',
      status: 'em_andamento',
      slaStartedAt: desk('2026-10-21T09:00'),
    } as const
    expect(isOverdue(ticket, desk('2026-10-21T12:59'))).toBe(false)
    expect(isOverdue(ticket, desk('2026-10-21T13:01'))).toBe(true)
    expect(isOverdue({ ...ticket, status: 'resolvido' }, desk('2026-10-22T13:01'))).toBe(false)
  })
})
