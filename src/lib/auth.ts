import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { getAuthTokenFromCookieHeader } from '@/lib/cookie'
import { Role } from '@/types'

const JWT_EXPIRES_IN = '7d'
const BCRYPT_SALT_ROUNDS = 10

export interface JwtPayload extends jwt.JwtPayload {
  userId: string
  role: Role
}

export interface AuthUser {
  userId: string
  role: Role
  name: string
}

export class AuthError extends Error {
  status: number
  code: string

  constructor(message: string, code: string, status: number) {
    super(message)
    this.name = 'AuthError'
    this.code = code
    this.status = status
  }
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error('JWT_SECRET is not configured')
  }
  return secret
}

function isRole(value: string): value is Role {
  return Object.values(Role).includes(value as Role)
}

function extractBearerToken(request: Request): string | null {
  const authorization = request.headers.get('authorization')
  if (!authorization) {
    return null
  }

  const [scheme, token] = authorization.split(' ')
  if (scheme !== 'Bearer' || !token) {
    return null
  }

  return token
}

function extractToken(request: Request): string | null {
  const cookieToken = getAuthTokenFromCookieHeader(request.headers.get('cookie'))
  if (cookieToken) {
    return cookieToken
  }

  return extractBearerToken(request)
}

async function findAuthUserById(userId: string): Promise<AuthUser | null> {
  const { prisma } = await import('@/lib/prisma')
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      role: true,
    },
  })

  if (!user) {
    return null
  }

  return {
    userId: user.id,
    role: user.role,
    name: user.name,
  }
}

export function signToken(payload: { userId: string; role: Role }): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN })
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret())
    if (typeof decoded !== 'object' || decoded === null) {
      return null
    }

    const userId = decoded.userId
    const role = decoded.role
    if (typeof userId !== 'string' || typeof role !== 'string' || !isRole(role)) {
      return null
    }

    return {
      ...decoded,
      userId,
      role,
    }
  } catch (error) {
    console.error('verifyToken failed:', error)
    return null
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS)
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

export async function getAuthUser(request: Request): Promise<AuthUser | null> {
  try {
    const injectedUserId = request.headers.get('x-auth-user-id')
    const injectedRole = request.headers.get('x-auth-role')

    if (injectedUserId && injectedRole && isRole(injectedRole)) {
      const user = await findAuthUserById(injectedUserId)
      if (!user || user.role !== injectedRole) {
        return null
      }

      return user
    }

    const token = extractToken(request)
    if (!token) {
      return null
    }

    const payload = verifyToken(token)
    if (!payload) {
      return null
    }

    return findAuthUserById(payload.userId)
  } catch (error) {
    console.error('getAuthUser failed:', error)
    return null
  }
}

export async function requireAuth(request: Request): Promise<AuthUser> {
  const user = await getAuthUser(request)
  if (!user) {
    throw new AuthError('未登录或登录已失效', 'UNAUTHORIZED', 401)
  }

  return user
}

export async function requireRole(request: Request, roles: Role[]): Promise<AuthUser> {
  const user = await requireAuth(request)
  if (!roles.includes(user.role)) {
    throw new AuthError('没有权限访问该资源', 'FORBIDDEN', 403)
  }

  return user
}
