import { setTimeout as sleep } from 'node:timers/promises'
import { createMiddleware } from 'hono/factory'
import { HTTPException } from 'hono/http-exception'

export interface ChaosOptions {
  failureRate: number
  lostResponseRate: number
  latencyMs: number
  outageEverySeconds: number
  outageDurationSeconds: number
}

export interface ChaosDeps {
  random?: () => number
  now?: () => number
  wait?: (ms: number) => Promise<unknown>
}

export const NO_CHAOS: ChaosOptions = {
  failureRate: 0,
  lostResponseRate: 0,
  latencyMs: 0,
  outageEverySeconds: 0,
  outageDurationSeconds: 0,
}

const unavailable = (headers: Record<string, string> = {}) =>
  new HTTPException(503, {
    res: Response.json({ error: 'service_unavailable' }, { status: 503, headers }),
  })

/** Seconds left in the current outage window, or 0 when the service is up. */
export function outageSecondsLeft(options: ChaosOptions, nowMs: number): number {
  if (options.outageEverySeconds === 0 || options.outageDurationSeconds === 0) return 0
  const elapsed = (nowMs / 1000) % options.outageEverySeconds
  return elapsed < options.outageDurationSeconds
    ? Math.ceil(options.outageDurationSeconds - elapsed)
    : 0
}

/** Simulates the unstable legacy system: latency, random 503s, outage windows and lost write responses. */
export function chaos(
  options: ChaosOptions,
  { random = Math.random, now = Date.now, wait = sleep }: ChaosDeps = {},
) {
  return createMiddleware(async (c, next) => {
    if (options.latencyMs > 0) await wait(options.latencyMs * (0.5 + random()))

    const outage = outageSecondsLeft(options, now())
    if (outage > 0) throw unavailable({ 'Retry-After': String(outage) })
    if (random() < options.failureRate) throw unavailable()

    await next()

    if (c.req.method === 'POST' && c.res.ok && random() < options.lostResponseRate) {
      c.res = undefined
      c.res = Response.json({ error: 'gateway_timeout' }, { status: 504 })
    }
  })
}
