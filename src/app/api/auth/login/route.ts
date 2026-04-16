import { comparePassword, signToken } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { appendSetCookie, buildAuthCookie } from '@/lib/cookie'
import { prisma } from '@/lib/prisma'
import { loginFailureRateLimiter } from '@/lib/rate-limiter'
import { Role } from '@/types'
import type { LoginRequestDTO } from '@/types'

function badRequest(message: string, code: string): Response {
  return error(message, code, 400)
}

const INVALID_CREDENTIALS_MESSAGE = '邮箱或密码错误'
const INVALID_CREDENTIALS_CODE = 'INVALID_CREDENTIALS'
const TOO_MANY_REQUESTS_MESSAGE = '登录失败次数过多，请 5 分钟后重试'

function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for')
  if (forwardedFor) {
    const [firstIp] = forwardedFor.split(',')
    if (firstIp) {
      return firstIp.trim()
    }
  }

  const realIp = request.headers.get('x-real-ip')
  if (realIp) {
    return realIp.trim()
  }

  return 'unknown'
}

function invalidCredentials(ip: string): Response {
  loginFailureRateLimiter.recordFailure(ip)
  return error(INVALID_CREDENTIALS_MESSAGE, INVALID_CREDENTIALS_CODE, 401)
}

export async function POST(request: Request): Promise<Response> {
  try {
    const ip = getClientIp(request)
    if (loginFailureRateLimiter.isBlocked(ip)) {
      return error(TOO_MANY_REQUESTS_MESSAGE, 'TOO_MANY_REQUESTS', 429)
    }

    const body = (await request.json()) as Partial<LoginRequestDTO>
    const email = body.email?.trim().toLowerCase()
    const password = body.password

    if (!email || !password) {
      return badRequest('邮箱和密码不能为空', 'INVALID_PARAMS')
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        passwordHash: true,
      },
    })

    if (!user) {
      return invalidCredentials(ip)
    }

    if (user.role === Role.VISITOR) {
      return invalidCredentials(ip)
    }

    if (!user.passwordHash) {
      return invalidCredentials(ip)
    }

    const isPasswordValid = await comparePassword(password, user.passwordHash)
    if (!isPasswordValid) {
      return invalidCredentials(ip)
    }

    loginFailureRateLimiter.reset(ip)

    const token = signToken({
      userId: user.id,
      role: user.role,
    })

    const response = success({
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        email: user.email,
      },
    })

    appendSetCookie(response, buildAuthCookie(token))
    return response
  } catch (err) {
    console.error('Auth login route failed:', err)
    return error('登录失败，请稍后重试', 'LOGIN_FAILED', 500)
  }
}
