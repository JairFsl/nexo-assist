export const MINUTE_MS = 60_000
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS

export const SERVICE_DESK_UTC_OFFSET_MS = -3 * HOUR_MS
export const OPENING_HOUR = 8
export const CLOSING_HOUR = 18
export const BUSINESS_DAY_MINUTES = (CLOSING_HOUR - OPENING_HOUR) * 60

const SATURDAY = 6
const SUNDAY = 0

/** Shifts an instant to the service desk wall clock; read the result with the getUTC* methods. */
export function toDeskClock(instant: Date): Date {
  return new Date(instant.getTime() + SERVICE_DESK_UTC_OFFSET_MS)
}

/** Converts a service desk wall-clock time (built with Date.UTC) back to an instant. */
export function fromDeskClock(wallClock: Date): Date {
  return new Date(wallClock.getTime() - SERVICE_DESK_UTC_OFFSET_MS)
}

function isWeekend(weekday: number): boolean {
  return weekday === SATURDAY || weekday === SUNDAY
}

/** Whether the instant falls on a Saturday or Sunday at the service desk. */
export function isDeskWeekend(instant: Date): boolean {
  return isWeekend(toDeskClock(instant).getUTCDay())
}

function deskDayAt(wallClockMs: number, dayOffset: number, hour: number): number {
  const day = new Date(wallClockMs)
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + dayOffset, hour)
}

/** Whether the service desk is open at the instant (Mon–Fri, 8h–18h desk time). */
export function isDeskOpen(instant: Date): boolean {
  const hour = toDeskClock(instant).getUTCHours()
  return !isDeskWeekend(instant) && hour >= OPENING_HOUR && hour < CLOSING_HOUR
}

/** Adds working minutes (Mon–Fri, 8h–18h desk time), skipping nights and weekends. */
export function addBusinessMinutes(start: Date, minutes: number): Date {
  let cursor = toDeskClock(start).getTime()
  let remaining = minutes * MINUTE_MS

  for (;;) {
    const weekday = new Date(cursor).getUTCDay()
    const opening = deskDayAt(cursor, 0, OPENING_HOUR)
    const closing = deskDayAt(cursor, 0, CLOSING_HOUR)

    if (isWeekend(weekday) || cursor >= closing) {
      cursor = deskDayAt(cursor, 1, OPENING_HOUR)
      continue
    }

    cursor = Math.max(cursor, opening)
    const available = closing - cursor
    if (remaining <= available) return fromDeskClock(new Date(cursor + remaining))

    remaining -= available
    cursor = deskDayAt(cursor, 1, OPENING_HOUR)
  }
}
