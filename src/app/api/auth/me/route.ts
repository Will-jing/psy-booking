import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { appendSetCookie, buildClearAuthCookie } from '@/lib/cookie'
import { prisma } from '@/lib/prisma'
import { Role } from '@/types'

export async function GET(request: Request): Promise<Response> {
  try {
    const authUser = await requireAuth(request)

    const user = await prisma.user.findUnique({
      where: { id: authUser.userId },
      select: {
        id: true,
        name: true,
        role: true,
        email: true,
        phone: true,
        avatar: true,
        counselorProfile: true,
      },
    })

    if (!user) {
      return error('用户不存在', 'USER_NOT_FOUND', 404)
    }

    return success({
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        email: user.email,
        phone: user.phone,
        avatar: user.avatar,
      },
      counselor: user.role === Role.COUNSELOR ? user.counselorProfile : null,
    })
  } catch (err) {
    if (err instanceof AuthError) {
      console.error('Auth me route unauthorized:', err)
      const response = error(err.message, err.code, err.status)
      if (err.status === 401) {
        appendSetCookie(response, buildClearAuthCookie())
      }
      return response
    }

    console.error('Auth me route failed:', err)
    return error('获取用户信息失败，请稍后重试', 'GET_ME_FAILED', 500)
  }
}
