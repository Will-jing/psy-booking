import { signToken } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { appendSetCookie, buildAuthCookie } from '@/lib/cookie'
import { prisma } from '@/lib/prisma'
import { Role } from '@/types'

const DEMO_VISITOR_OPEN_ID = 'wx_openid_chenxiaoyu'

export async function POST(): Promise<Response> {
  try {
    const visitor = await prisma.user.findUnique({
      where: { wechatOpenId: DEMO_VISITOR_OPEN_ID },
      select: {
        id: true,
        name: true,
        role: true,
        wechatOpenId: true,
      },
    })

    if (!visitor || visitor.role !== Role.VISITOR) {
      console.error('Demo visitor login failed: visitor seed user missing or invalid role')
      return error('演示来访者账号不存在，请先初始化种子数据', 'DEMO_VISITOR_NOT_FOUND', 404)
    }

    const token = signToken({
      userId: visitor.id,
      role: visitor.role,
    })

    const response = success({
      user: {
        id: visitor.id,
        name: visitor.name,
        role: visitor.role,
        wechatOpenId: visitor.wechatOpenId,
      },
      mode: 'DEMO_VISITOR',
    })

    appendSetCookie(response, buildAuthCookie(token))
    return response
  } catch (err) {
    console.error('Demo visitor login route failed:', err)
    return error('演示登录失败，请稍后重试', 'DEMO_VISITOR_LOGIN_FAILED', 500)
  }
}
