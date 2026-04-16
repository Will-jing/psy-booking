import { signToken } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'
import { Role } from '@/types'

interface WechatCode2SessionResponse {
  openid?: string
  session_key?: string
  unionid?: string
  errcode?: number
  errmsg?: string
}

function getWechatConfig(): { appId: string; secret: string } | null {
  const appId = process.env.WECHAT_APPID
  const secret = process.env.WECHAT_SECRET
  if (!appId || !secret) {
    return null
  }

  return { appId, secret }
}

async function requestWechatSession(code: string): Promise<WechatCode2SessionResponse | null> {
  const config = getWechatConfig()
  if (!config) {
    return null
  }

  const search = new URLSearchParams({
    appid: config.appId,
    secret: config.secret,
    js_code: code,
    grant_type: 'authorization_code',
  })

  const response = await fetch(`https://api.weixin.qq.com/sns/jscode2session?${search.toString()}`)
  if (!response.ok) {
    console.error('WeChat API response status error:', response.status, response.statusText)
    return null
  }

  return (await response.json()) as WechatCode2SessionResponse
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as { code?: string }
    const code = body.code?.trim()
    if (!code) {
      return error('缺少微信登录 code', 'INVALID_PARAMS', 400)
    }

    const config = getWechatConfig()
    if (!config) {
      console.error('WeChat login config missing: WECHAT_APPID or WECHAT_SECRET')
      return error('微信登录服务暂不可用，请稍后重试', 'WECHAT_CONFIG_MISSING', 500)
    }

    const wechatResult = await requestWechatSession(code)
    if (!wechatResult) {
      return error('微信登录失败，请稍后重试', 'WECHAT_LOGIN_FAILED', 502)
    }

    if (!wechatResult.openid) {
      console.error('WeChat login failed with payload:', wechatResult)
      return error('微信登录失败，请稍后重试', 'WECHAT_LOGIN_FAILED', 502)
    }

    if (typeof wechatResult.errcode === 'number' && wechatResult.errcode !== 0) {
      console.error('WeChat API returned errcode:', wechatResult.errcode, wechatResult.errmsg)
      return error('微信登录失败，请稍后重试', 'WECHAT_LOGIN_FAILED', 502)
    }

    const visitor = await prisma.user.upsert({
      where: { wechatOpenId: wechatResult.openid },
      update: {},
      create: {
        wechatOpenId: wechatResult.openid,
        role: Role.VISITOR,
        name: `微信用户${wechatResult.openid.slice(-6)}`,
      },
      select: {
        id: true,
        role: true,
      },
    })

    const token = signToken({
      userId: visitor.id,
      role: visitor.role,
    })

    return success({ token })
  } catch (err) {
    console.error('Auth wechat route failed:', err)
    return error('微信登录失败，请稍后重试', 'WECHAT_LOGIN_FAILED', 500)
  }
}
