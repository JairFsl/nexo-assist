import { describe, expect, it } from 'vitest'
import {
  formatDate,
  formatDateTime,
  formatDaysAgo,
  formatDeadline,
  formatTime,
  formatWeekdayDateTime,
} from './format'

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

describe('formatDateTime', () => {
  it('shows day, month and desk time', () => {
    const date = desk('2026-10-16T14:20')
    expect(formatDate(date)).toBe('16 out')
    expect(formatDateTime(date)).toBe('16 out, 14:20')
    expect(formatWeekdayDateTime(date)).toBe('sex 16 out, 14:20')
  })
})

describe('formatDeadline', () => {
  const friday = new Date('2026-12-11T20:55:00Z')

  it('shows only the time on the same day and the weekday otherwise', () => {
    expect(formatDeadline(new Date('2026-12-11T21:10:00Z'), friday)).toBe('18:10')
    expect(formatDeadline(new Date('2026-12-14T11:25:00Z'), friday)).toBe('seg 14 dez, 08:25')
  })
})
