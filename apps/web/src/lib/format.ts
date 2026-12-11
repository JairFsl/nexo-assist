import { DAY_MS, toDeskClock } from '@nexo/domain'

const deskDay = (date: Date) => Math.floor(toDeskClock(date).getTime() / DAY_MS)

/** Relative day in Portuguese on the desk calendar: "hoje", "ontem" or "há N dias". */
export function formatDaysAgo(date: Date, now: Date = new Date()): string {
  const days = deskDay(now) - deskDay(date)
  if (days <= 0) return 'hoje'
  if (days === 1) return 'ontem'
  return `há ${String(days)} dias`
}

const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})

/** Desk-time clock reading, e.g. "13:43". */
export function formatTime(date: Date): string {
  return timeFormat.format(toDeskClock(date))
}
