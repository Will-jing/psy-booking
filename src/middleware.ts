import { NextRequest, NextResponse } from 'next/server'
import { AUTH_COOKIE_NAME, buildClearAuthCookie } from '@/lib/cookie'

const PUBLIC_ROUTES = new Set(['/api/auth/login', '/api/auth/wechat', '/api/auth/demo-visitor'])
const PUBLIC_GET_PREFIXES = ['/api/counselors', '/api/schedules']
const VALID_ROLES = new Set(['VISITOR', 'COUNSELOR', 'ADMIN'])

interface MiddlewareJwtPayload {
  userId: string
  role: string
  exp?: number
}

function isPublicRoute(pathname: string, method: string): boolean {
  if (PUBLIC_ROUTES.has(pathname)) {
    return true
  }

  if (method === 'GET' && PUBLIC_GET_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return true
  }

  return false
}

function unauthorizedResponse(message = '未登录或登录已失效', shouldClearCookie = false): NextResponse {
  const response = NextResponse.json(
    {
      success: false,
      error: message,
      code: 'UNAUTHORIZED',
    },
    { status: 401 },
  )

  if (shouldClearCookie) {
    response.headers.append('Set-Cookie', buildClearAuthCookie())
  }

  return response
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
  const padLength = normalized.length % 4 === 0 ? 0 : 4 - (normalized.length % 4)
  const padded = normalized + '='.repeat(padLength)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }

  return bytes
}

function parsePayload(tokenPart: string): Record<string, unknown> | null {
  try {
    const payloadBytes = base64UrlToUint8Array(tokenPart)
    const payloadText = new TextDecoder().decode(payloadBytes)
    const parsed = JSON.parse(payloadText)
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    return parsed as Record<string, unknown>
  } catch (error) {
    console.error('Middleware parse JWT payload failed:', error)
    return null
  }
}

async function verifyJwt(token: string, secret: string): Promise<MiddlewareJwtPayload | null> {
  try {
    const tokenParts = token.split('.')
    if (tokenParts.length !== 3) {
      return null
    }

    const [headerPart, payloadPart, signaturePart] = tokenParts
    const header = parsePayload(headerPart)
    const payload = parsePayload(payloadPart)

    if (!header || !payload || header.alg !== 'HS256') {
      return null
    }

    const rawSignature = base64UrlToUint8Array(signaturePart)
    const data = new TextEncoder().encode(`${headerPart}.${payloadPart}`)
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    )

    const isValidSignature = await crypto.subtle.verify('HMAC', key, rawSignature, data)
    if (!isValidSignature) {
      return null
    }

    const userId = payload.userId
    const role = payload.role
    const exp = payload.exp
    if (typeof userId !== 'string' || typeof role !== 'string' || !VALID_ROLES.has(role)) {
      return null
    }

    if (typeof exp === 'number' && exp * 1000 <= Date.now()) {
      return null
    }

    return {
      userId,
      role,
      exp: typeof exp === 'number' ? exp : undefined,
    }
  } catch (error) {
    console.error('Middleware verify JWT failed:', error)
    return null
  }
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl

  if (isPublicRoute(pathname, request.method)) {
    return NextResponse.next()
  }

  const secret = process.env.JWT_SECRET
  if (!secret) {
    console.error('JWT_SECRET is missing in middleware')
    return unauthorizedResponse('认证服务配置异常')
  }

  const cookieToken = request.cookies.get(AUTH_COOKIE_NAME)?.value
  let token = cookieToken ?? null

  if (!token) {
    const authorization = request.headers.get('authorization')
    if (authorization) {
      const [scheme, authorizationToken] = authorization.split(' ')
      if (scheme === 'Bearer' && authorizationToken) {
        token = authorizationToken
      }
    }
  }

  if (!token) {
    return unauthorizedResponse()
  }

  const payload = await verifyJwt(token, secret)
  if (!payload) {
    return unauthorizedResponse('未登录或登录已失效', Boolean(cookieToken))
  }

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-auth-user-id', payload.userId)
  requestHeaders.set('x-auth-role', payload.role)

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })
}

export const config = {
  matcher: ['/api/((?!auth/login|auth/wechat).*)'],
}
