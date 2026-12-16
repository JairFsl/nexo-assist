import { describe, expect, it } from 'vitest'
import { loadEnv } from './env'

describe('loadEnv', () => {
  it('applies defaults that work locally, with the failure simulation off', () => {
    expect(loadEnv({ TICKETS_SERVICE_TOKEN: 'a-token-with-16-chars' })).toEqual({
      TICKETS_SERVICE_PORT: 4000,
      TICKETS_SERVICE_TOKEN: 'a-token-with-16-chars',
      TICKETS_DB_URL: 'file:data/tickets.db',
      TICKETS_FAILURE_RATE: 0,
      TICKETS_LOST_RESPONSE_RATE: 0,
      TICKETS_LATENCY_MS: 0,
      TICKETS_OUTAGE_EVERY_S: 0,
      TICKETS_OUTAGE_DURATION_S: 0,
    })
  })

  it('rejects an outage as long as its cycle (the service would never come back)', () => {
    expect(() =>
      loadEnv({
        TICKETS_SERVICE_TOKEN: 'a-token-with-16-chars',
        TICKETS_OUTAGE_EVERY_S: '10',
        TICKETS_OUTAGE_DURATION_S: '10',
      }),
    ).toThrow(/TICKETS_OUTAGE_DURATION_S precisa ser menor/)
  })

  it('fails fast with a message that points to .env.example', () => {
    expect(() => loadEnv({ TICKETS_FAILURE_RATE: '2' })).toThrow(
      /\.env\.example[\s\S]*TICKETS_SERVICE_TOKEN[\s\S]*TICKETS_FAILURE_RATE/,
    )
  })

  it('requires a remote database on Vercel, where the disk is read-only', () => {
    const token = { TICKETS_SERVICE_TOKEN: 'a'.repeat(16) }
    expect(() => loadEnv({ ...token, VERCEL: '1' })).toThrow(/TICKETS_DB_URL/)
    expect(
      loadEnv({ ...token, VERCEL: '1', TICKETS_DB_URL: 'libsql://nexo.turso.io' }),
    ).toMatchObject({
      TICKETS_DB_URL: 'libsql://nexo.turso.io',
    })
  })
})
