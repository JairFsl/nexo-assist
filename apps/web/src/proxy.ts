import { NextResponse, type NextRequest } from 'next/server'
import { HOME_BY_ROLE, roleForPath } from '@/lib/routes'
import { decodeSession, SESSION_COOKIE } from '@/server/session-token'

const PUBLIC_PATHS = new Set(['/entrar', '/sessao-invalida'])

export async function proxy(request: NextRequest) {
  const isServerAction = request.method === 'POST' && request.headers.has('next-action')
  if (isServerAction) return NextResponse.next()

  const { pathname } = request.nextUrl
  const goTo = (path: string) => NextResponse.redirect(new URL(path, request.url))
  const token = request.cookies.get(SESSION_COOKIE)?.value
  const session = await decodeSession(token)

  if (!session) {
    const response = PUBLIC_PATHS.has(pathname)
      ? NextResponse.next()
      : pathname.startsWith('/api/')
        ? NextResponse.json({ error: 'sessao_invalida' }, { status: 401 })
        : goTo('/entrar')
    if (token) response.cookies.delete(SESSION_COOKIE)
    return response
  }
  if (pathname === '/' || pathname === '/entrar') return goTo(HOME_BY_ROLE[session.role])

  const areaRole = roleForPath(pathname)
  return areaRole && areaRole !== session.role
    ? goTo(HOME_BY_ROLE[session.role])
    : NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|dev/).*)'],
}
