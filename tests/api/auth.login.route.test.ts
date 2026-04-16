import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocked = vi.hoisted(() => {
  return {
    Role: {
      VISITOR: 'VISITOR',
      COUNSELOR: 'COUNSELOR',
      ADMIN: 'ADMIN',
    },
    prismaMock: {
      user: {
        findUnique: vi.fn(),
      },
    },
    comparePasswordMock: vi.fn(),
    signTokenMock: vi.fn(),
    limiterMock: {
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

vi.mock('@/lib/auth', () => ({
  comparePassword: mocked.comparePasswordMock,
  signToken: mocked.signTokenMock,
}))

vi.mock('@/lib/rate-limiter', () => ({
  loginFailureRateLimiter: mocked.limiterMock,
}))

import { POST as login } from '@/app/api/auth/login/route'
import { AUTH_COOKIE_NAME } from '@/lib/cookie'

function buildRequest(body: unknown, ip = '127.0.0.1'): Request {
  return new Request('http://localhost/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
  })
}

describe('Auth login route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocked.limiterMock.isBlocked.mockReturnValue(false)
    mocked.limiterMock.recordFailure.mockReturnValue(1)
  })

  it('用户不存在时返回统一凭证错误', async () => {
    mocked.prismaMock.user.findUnique.mockResolvedValue(null)

    const response = await login(
      buildRequest({
        email: 'missing@example.com',
        password: 'secret',
      }),
    )
    const payload = (await response.json()) as {
      success: boolean
      error: string
      code: string
    }

    expect(response.status).toBe(401)
    expect(payload.success).toBe(false)
    expect(payload.error).toBe('邮箱或密码错误')
    expect(payload.code).toBe('INVALID_CREDENTIALS')
    expect(mocked.limiterMock.recordFailure).toHaveBeenCalledWith('127.0.0.1')
  })

  it('密码错误时返回统一凭证错误', async () => {
    mocked.prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      name: '管理员',
      email: 'admin@psy.com',
      role: mocked.Role.ADMIN,
      passwordHash: 'hashed-password',
    })
    mocked.comparePasswordMock.mockResolvedValue(false)

    const response = await login(
      buildRequest({
        email: 'admin@psy.com',
        password: 'wrong',
      }),
    )
    const payload = (await response.json()) as {
      success: boolean
      error: string
      code: string
    }

    expect(response.status).toBe(401)
    expect(payload.success).toBe(false)
    expect(payload.error).toBe('邮箱或密码错误')
    expect(payload.code).toBe('INVALID_CREDENTIALS')
  })

  it('超过失败阈值时返回 429', async () => {
    mocked.limiterMock.isBlocked.mockReturnValue(true)

    const response = await login(
      buildRequest({
        email: 'admin@psy.com',
        password: 'any',
      }),
    )
    const payload = (await response.json()) as {
      success: boolean
      code: string
    }

    expect(response.status).toBe(429)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('TOO_MANY_REQUESTS')
    expect(mocked.prismaMock.user.findUnique).not.toHaveBeenCalled()
  })

  it('登录成功后写入 httpOnly cookie', async () => {
    mocked.prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      name: '管理员',
      email: 'admin@psy.com',
      role: mocked.Role.ADMIN,
      passwordHash: 'hashed-password',
    })
    mocked.comparePasswordMock.mockResolvedValue(true)
    mocked.signTokenMock.mockReturnValue('signed-token')

    const response = await login(
      buildRequest({
        email: 'admin@psy.com',
        password: 'correct',
      }),
    )
    const payload = (await response.json()) as {
      success: boolean
      data: {
        user: { id: string }
      }
    }
    const setCookie = response.headers.get('set-cookie')

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.user.id).toBe('user-1')
    expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=signed-token`)
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
    expect(mocked.limiterMock.reset).toHaveBeenCalledWith('127.0.0.1')
  })
})
