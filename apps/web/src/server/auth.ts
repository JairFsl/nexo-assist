import 'server-only'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { findUser, type AnalystUser, type AppUser, type EmployeeUser } from './directory'
import { readSession } from './session'
import { HOME_BY_ROLE, type Role } from '@/lib/routes'

/** Signed-in user for this request, or null; memoized per render. */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  const session = await readSession()
  return session ? (findUser(session.userId, session.role) ?? null) : null
})

async function requireRole<R extends Role>(role: R): Promise<Extract<AppUser, { role: R }>> {
  const user = await getCurrentUser()
  if (!user) redirect((await readSession()) ? '/sessao-invalida' : '/entrar')
  if (user.role !== role) redirect(HOME_BY_ROLE[user.role])
  return user as Extract<AppUser, { role: R }>
}

/** Signed-in employee, or a redirect to the login (or to the analyst console). */
export function requireEmployee(): Promise<EmployeeUser> {
  return requireRole('employee')
}

/** Signed-in analyst, or a redirect to the login (or to the employee area). */
export function requireAnalyst(): Promise<AnalystUser> {
  return requireRole('analyst')
}
