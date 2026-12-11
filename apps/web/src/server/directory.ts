import 'server-only'
import type { Analyst, Employee } from '@nexo/domain'
import { seedAnalysts, seedEmployees } from '@nexo/domain/seed'
import type { Role } from '@/lib/routes'

export type EmployeeUser = Employee & { role: 'employee' }
export type AnalystUser = Analyst & { role: 'analyst' }
export type AppUser = EmployeeUser | AnalystUser

function directory(): AppUser[] {
  return [
    ...seedEmployees(new Date()).map((employee) => ({ ...employee, role: 'employee' as const })),
    ...seedAnalysts().map((analyst) => ({ ...analyst, role: 'analyst' as const })),
  ]
}

/** Corporate directory lookup by e-mail (case-insensitive). */
export function findUserByEmail(email: string): AppUser | undefined {
  const normalized = email.trim().toLowerCase()
  return directory().find((user) => user.email === normalized)
}

/** Corporate directory lookup by id and role. */
export function findUser(id: string, role: Role): AppUser | undefined {
  return directory().find((user) => user.id === id && user.role === role)
}
