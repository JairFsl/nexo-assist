import 'server-only'
import { DAY_MS, HOUR_MS } from '@nexo/domain'
import { cookies } from 'next/headers'
import { decodeSession, encodeSession, SESSION_COOKIE, type Session } from './session-token'

const REMEMBERED_MS = 30 * DAY_MS
const BROWSER_SESSION_MS = 12 * HOUR_MS

/** Starts a session; "remember" keeps it for 30 days, otherwise it ends with the browser (max 12h). */
export async function createSession(session: Session, { remember }: { remember: boolean }) {
  const maxAgeMs = remember ? REMEMBERED_MS : BROWSER_SESSION_MS
  const token = await encodeSession(session, maxAgeMs)
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(remember && { maxAge: maxAgeMs / 1000 }),
  })
}

/** Session from the request cookie, verified; null when absent or invalid. */
export async function readSession(): Promise<Session | null> {
  const cookieStore = await cookies()
  return decodeSession(cookieStore.get(SESSION_COOKIE)?.value)
}

/** Ends the session by removing its cookie. */
export async function deleteSession() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}
