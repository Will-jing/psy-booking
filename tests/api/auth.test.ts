import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestUser } from '../helpers/setup'

const mocked = vi.hoisted(() => {
  class AuthError extends Error {
    code: string
    status: number

    constructor(message: string, code: string, status: number) {
      super(message)
      this.name = 'AuthError'
      this.code = code
      this.status = status
    }
  }

  return {
    Role: {
      VISITOR: 'VISITOR',
      COUNSELOR: 'COUNSELOR',
      ADMIN: 'ADMIN',
    },
    AuthError,
    prismaMock: {
      user: {
        findUnique: vi.fn(),
      },
    },
    comparePasswordMock: vi.fn(),
    signTokenMock: vi.fn(),
    requireAuthMock: vi.fn(),
    loginLimiterMock: {
      isBlocked: vi.fn(),
      recordFailure: vi.fn(),
      reset: vi.fn(),
    },
  }
})

vi.mock('@prisma/client', () => ({
  Role: mocked.Role,
}))

vi.mock('@/lib/prisma', () => ({
  prisma: mocked.prismaMock,
}))

vi.mock('@/lib/rate-limiter', () => ({
  loginFailureRateLimiter: mocked.loginLimiterMock,
}))

vi.mock('@/lib/auth', () => ({
  AuthError: mocked.AuthError,
  comparePassword: mocked.comparePasswordMock,
  signToken: mocked.signTokenMock,
  requireAuth: mocked.requireAuthMock,
}))

import { POST as login } from '@/app/api/auth/login/route'
import { GET as getMe } from '@/app/api/auth/me/route'
import { AUTH_COOKIE_NAME } from '@/lib/cookie'

function buildJsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': '127.0.0.1',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe('Auth API integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocked.loginLimiterMock.isBlocked.mockReturnValue(false)
    mocked.loginLimiterMock.recordFailure.mockReturnValue(1)
  })

  it('正常登录成功', async () => {
    mocked.prismaMock.user.findUnique.mockResolvedValue(
      createTestUser({
        id: 'admin-1',
        role: mocked.Role.ADMIN,
        email: 'admin@example.com',
      }),
    )
    mocked.comparePasswordMock.mockResolvedValue(true)
    mocked.signTokenMock.mockReturnValue('token-1')

    const response = await login(
      buildJsonRequest('http://localhost/api/auth/login', 'POST', {
        email: 'admin@example.com',
        password: 'correct-password',
      }),
    )
    const payload = (await response.json()) as {
      success: boolean
      data: { user: { id: string; role: string } }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.user.id).toBe('admin-1')
    expect(payload.data.user.role).toBe(mocked.Role.ADMIN)
    expect(response.headers.get('set-cookie')).toContain(`${AUTH_COOKIE_NAME}=token-1`)
    expect(mocked.loginLimiterMock.reset).toHaveBeenCalledWith('127.0.0.1')
  })

  it('错误密码登录失败', async () => {
    mocked.prismaMock.user.findUnique.mockResolvedValue(
      createTestUser({
        id: 'admin-1',
        role: mocked.Role.ADMIN,
        email: 'admin@example.com',
      }),
    )
    mocked.comparePasswordMock.mockResolvedValue(false)

    const response = await login(
      buildJsonRequest('http://localhost/api/auth/login', 'POST', {
        email: 'admin@example.com',
        password: 'wrong-password',
      }),
    )
    const payload = (await response.json()) as {
      success: boolean
      code: string
      error: string
    }

    expect(response.status).toBe(401)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('INVALID_CREDENTIALS')
    expect(payload.error).toBe('邮箱或密码错误')
  })

  it('VISITOR 不能密码登录', async () => {
    mocked.prismaMock.user.findUnique.mockResolvedValue(
      createTestUser({
        id: 'visitor-1',
        role: mocked.Role.VISITOR,
        email: 'visitor@example.com',
      }),
    )

    const response = await login(
      buildJsonRequest('http://localhost/api/auth/login', 'POST', {
        email: 'visitor@example.com',
        password: 'any-password',
      }),
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(401)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('INVALID_CREDENTIALS')
    expect(mocked.comparePasswordMock).not.toHaveBeenCalled()
  })

  it('获取当前用户信息', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.user.findUnique.mockResolvedValue({
      id: 'admin-1',
      name: '管理员',
      role: mocked.Role.ADMIN,
      email: 'admin@example.com',
      phone: '13800000000',
      avatar: null,
      counselorProfile: null,
    })

    const response = await getMe(buildJsonRequest('http://localhost/api/auth/me', 'GET'))
    const payload = (await response.json()) as {
      success: boolean
      data: { user: { id: string; role: string } }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.user.id).toBe('admin-1')
    expect(payload.data.user.role).toBe(mocked.Role.ADMIN)
  })

  it('未登录获取当前用户时返回 401 并清理 Cookie', async () => {
    mocked.requireAuthMock.mockRejectedValue(
      new mocked.AuthError('未登录或登录已失效', 'UNAUTHORIZED', 401),
    )

    const response = await getMe(buildJsonRequest('http://localhost/api/auth/me', 'GET'))
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(401)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('UNAUTHORIZED')
    expect(response.headers.get('set-cookie')).toContain(`${AUTH_COOKIE_NAME}=`)
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
  })
})
