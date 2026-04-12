import { NextRequest, NextResponse } from 'next/server'

// NextAuth v5 session cookie names (HTTP dev / HTTPS prod)
const SESSION_COOKIE_NAMES = [
  'authjs.session-token',
  '__Secure-authjs.session-token',
]

export function proxy(req: NextRequest) {
  const hasSession = SESSION_COOKIE_NAMES.some((name) => req.cookies.has(name))

  if (!hasSession) {
    const loginUrl = new URL('/login', req.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  // Protect all routes except /login, /signup, and Next.js internals
  matcher: ['/((?!login|signup|api/auth|_next/static|_next/image|favicon.ico|manifest.json|icons).*)'],
}
