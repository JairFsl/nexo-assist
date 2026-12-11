import { describe, expect, it } from 'vitest'
import { formatDaysAgo, formatTime } from './format'

const desk = (localTime: string) => new Date(`${localTime}:00-03:00`)

describe('formatDaysAgo', () => {
  const now = desk('2026-10-21T09:00')

  it.each([
    ['2026-10-21T08:00', 'hoje'],
    ['2026-10-20T23:59', 'ontem'],
    ['2026-10-19T00:01', 'há 2 dias'],
    ['2026-09-09T12:00', 'há 42 dias'],
  ])('%s → %s', (date, expected) => {
    expect(formatDaysAgo(desk(date), now)).toBe(expected)
  })

  it('counts calendar days at the desk, not 24-hour periods', () => {
    expect(formatDaysAgo(desk('2026-10-20T23:00'), desk('2026-10-21T00:30'))).toBe('ontem')
  })
})

describe('formatTime', () => {
  it('shows the desk wall clock regardless of the server time zone', () => {
    expect(formatTime(new Date('2026-10-21T16:43:00Z'))).toBe('13:43')
  })
})
