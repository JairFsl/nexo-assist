import { NextResponse, type NextRequest } from 'next/server'
import { HOME_BY_ROLE } from '@/lib/routes'
import { getCurrentUser } from '@/server/auth'
import { SESSION_COOKIE } from '@/server/session-token'

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  const response = NextResponse.redirect(
    new URL(user ? HOME_BY_ROLE[user.role] : '/entrar', request.url),
  )
  if (!user) response.cookies.delete(SESSION_COOKIE)
  return response
}
