export const ROLES = ['employee', 'analyst'] as const
export type Role = (typeof ROLES)[number]

export const HOME_BY_ROLE = {
  employee: '/atendimento',
  analyst: '/console',
} as const satisfies Record<Role, string>

const AREAS: readonly (readonly [prefix: string, role: Role])[] = [
  ['/atendimento', 'employee'],
  ['/perfil', 'employee'],
  ['/console', 'analyst'],
]

/** Whether `pathname` is `prefix` itself or one of its sub-routes. */
export function isPathUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/** Role allowed in the area that contains `pathname`; undefined for routes outside any area. */
export function roleForPath(pathname: string): Role | undefined {
  return AREAS.find(([prefix]) => isPathUnder(pathname, prefix))?.[1]
}
