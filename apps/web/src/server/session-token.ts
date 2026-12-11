import 'server-only'
import { jwtVerify, SignJWT } from 'jose'
import { z } from 'zod'
import { ROLES, type Role } from '@/lib/routes'

export const SESSION_COOKIE = 'nexo_session'

export interface Session {
  userId: string
  role: Role
}

const PayloadSchema = z.object({ sub: z.string().min(1), role: z.enum(ROLES) })
const DEVELOPMENT_SECRET = 'nexo-assist-development-only-session-secret'
const MIN_SECRET_LENGTH = 32

let cachedKey: Uint8Array | undefined

function signingKey(): Uint8Array {
  if (!cachedKey) {
    const configured = process.env.SESSION_SECRET?.trim() ?? ''
    const fallback = process.env.NODE_ENV === 'production' ? '' : DEVELOPMENT_SECRET
    const secret = configured === '' ? fallback : configured
    if (secret.length < MIN_SECRET_LENGTH) {
      throw new Error(
        `SESSION_SECRET inválida (veja .env.example): use pelo menos ${String(MIN_SECRET_LENGTH)} caracteres`,
      )
    }
    cachedKey = new TextEncoder().encode(secret)
  }
  return cachedKey
}

/** Signs the session as a compact HS256 JWT that expires after `maxAgeMs`. */
export function encodeSession({ userId, role }: Session, maxAgeMs: number): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(new Date(Date.now() + maxAgeMs))
    .sign(signingKey())
}

/** Verifies a session token; null when it is missing, tampered with or expired. */
export async function decodeSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null
  const key = signingKey()
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] })
    const parsed = PayloadSchema.safeParse(payload)
    return parsed.success ? { userId: parsed.data.sub, role: parsed.data.role } : null
  } catch {
    return null
  }
}
