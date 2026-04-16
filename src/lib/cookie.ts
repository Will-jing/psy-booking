const AUTH_COOKIE_NAME = 'psy_booking_auth'
const AUTH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7

export { AUTH_COOKIE_MAX_AGE_SECONDS, AUTH_COOKIE_NAME }

interface CookieOptions {
  httpOnly?: boolean
  secure?: boolean
  sameSite?: 'Strict' | 'Lax' | 'None'
  path?: string
  maxAge?: number
}

function serializeCookie(name: string, value: string, options: CookieOptions): string {
  const parts: string[] = [`${name}=${encodeURIComponent(value)}`]

  if (typeof options.maxAge === 'number') {
    parts.push(`Max-Age=${options.maxAge}`)
  }
  if (options.path) {
    parts.push(`Path=${options.path}`)
  }
  if (options.httpOnly) {
    parts.push('HttpOnly')
  }
  if (options.secure) {
    parts.push('Secure')
  }
  if (options.sameSite) {
    parts.push(`SameSite=${options.sameSite}`)
  }

  return parts.join('; ')
}

export function buildAuthCookie(token: string): string {
  return serializeCookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    // Production must use HTTPS so secure cookies can be sent safely.
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax',
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE_SECONDS,
  })
}

export function buildClearAuthCookie(): string {
  return serializeCookie(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax',
    path: '/',
    maxAge: 0,
  })
}

export function appendSetCookie(response: Response, cookieValue: string): void {
  response.headers.append('Set-Cookie', cookieValue)
}

export function getAuthTokenFromCookieHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) {
    return null
  }

  const cookiePairs = cookieHeader.split(';')
  for (const cookiePair of cookiePairs) {
    const [rawName, ...rawValueParts] = cookiePair.trim().split('=')
    if (rawName !== AUTH_COOKIE_NAME) {
      continue
    }

    const rawValue = rawValueParts.join('=')
    if (!rawValue) {
      return null
    }

    return decodeURIComponent(rawValue)
  }

  return null
}
