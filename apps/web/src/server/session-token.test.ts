import { HOUR_MS } from '@nexo/domain'
import { SignJWT } from 'jose'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { decodeSession, encodeSession } from './session-token'

const SECRET = 'unit-test-session-secret-0123456789'

beforeAll(() => {
  process.env.SESSION_SECRET = SECRET
})

const payloadOf = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as Record<
    string,
    unknown
  >

const sign = (payload: Record<string, unknown>, secret = SECRET, expiresIn = '1h') =>
  new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret))

describe('session token', () => {
  it('round-trips the user id and role', async () => {
    const token = await encodeSession({ userId: 'ana.souza', role: 'employee' }, HOUR_MS)
    await expect(decodeSession(token)).resolves.toEqual({ userId: 'ana.souza', role: 'employee' })
  })

  it('carries only the id, the role and the timestamps', async () => {
    const token = await encodeSession({ userId: 'ana.souza', role: 'employee' }, HOUR_MS)
    const payload = payloadOf(token)
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'role', 'sub'])
  })

  it('expires after the given lifetime', async () => {
    const token = await encodeSession({ userId: 'ana.souza', role: 'employee' }, 12 * HOUR_MS)
    const { exp, iat } = payloadOf(token) as { exp: number; iat: number }
    expect(exp - iat).toBe(12 * 60 * 60)
  })

  it.each([
    ['missing', undefined],
    ['garbage', 'not.a.jwt'],
  ])('rejects a %s token', async (_, token) => {
    await expect(decodeSession(token)).resolves.toBeNull()
  })

  it('rejects a token signed with another secret', async () => {
    const token = await sign(
      { sub: 'ana.souza', role: 'employee' },
      'another-secret-0123456789-abcdefgh',
    )
    await expect(decodeSession(token)).resolves.toBeNull()
  })

  it('rejects an expired token', async () => {
    const token = await sign({ sub: 'ana.souza', role: 'employee' }, SECRET, '-1s')
    await expect(decodeSession(token)).resolves.toBeNull()
  })

  it('rejects an unknown role', async () => {
    const token = await sign({ sub: 'ana.souza', role: 'admin' })
    await expect(decodeSession(token)).resolves.toBeNull()
  })

  it('rejects an unsigned (alg none) token', async () => {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const token = `${encode({ alg: 'none' })}.${encode({ sub: 'ana.souza', role: 'analyst' })}.`
    await expect(decodeSession(token)).resolves.toBeNull()
  })
})

describe('session secret', () => {
  beforeEach(() => {
    vi.resetModules()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('refuses to run in production without a secret, instead of logging everyone out', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SESSION_SECRET', '')
    const { decodeSession: decode } = await import('./session-token')
    await expect(decode('a.b.c')).rejects.toThrow(/SESSION_SECRET/)
  })

  it('uses a local key in development when none is configured', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('SESSION_SECRET', '')
    const { decodeSession: decode, encodeSession: encode } = await import('./session-token')
    const token = await encode({ userId: 'rafael.lima', role: 'analyst' }, HOUR_MS)
    await expect(decode(token)).resolves.toEqual({ userId: 'rafael.lima', role: 'analyst' })
  })
})
