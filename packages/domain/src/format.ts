import { DAY_MS, toDeskClock } from './business-time'

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const
const MONTHS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const

const pad = (value: number) => String(value).padStart(2, '0')
const deskDay = (date: Date) => Math.floor(toDeskClock(date).getTime() / DAY_MS)

/** Relative day in Portuguese on the desk calendar: "hoje", "ontem" or "há N dias". */
export function formatDaysAgo(date: Date, now: Date = new Date()): string {
  const days = deskDay(now) - deskDay(date)
  if (days <= 0) return 'hoje'
  if (days === 1) return 'ontem'
  return `há ${String(days)} dias`
}

/** Desk-time clock reading, e.g. "13:43". */
export function formatTime(date: Date): string {
  const clock = toDeskClock(date)
  return `${pad(clock.getUTCHours())}:${pad(clock.getUTCMinutes())}`
}

/** Desk-time day, e.g. "16 out". */
export function formatDate(date: Date): string {
  const clock = toDeskClock(date)
  return `${pad(clock.getUTCDate())} ${MONTHS[clock.getUTCMonth()] ?? ''}`
}

/** Desk-time day and clock, e.g. "16 out, 14:20". */
export function formatDateTime(date: Date): string {
  return `${formatDate(date)}, ${formatTime(date)}`
}

/** Desk-time day with weekday, e.g. "qua 21 out, 09:43", so the agent can reason about business days. */
export function formatWeekdayDateTime(date: Date): string {
  return `${WEEKDAYS[toDeskClock(date).getUTCDay()] ?? ''} ${formatDateTime(date)}`
}
