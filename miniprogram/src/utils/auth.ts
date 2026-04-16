import Taro from '@tarojs/taro'

import { login, wechatLogin } from '../api/auth'

const TOKEN_KEY = 'token'

export function checkLogin(): boolean {
  const token = Taro.getStorageSync<string>(TOKEN_KEY)
  return Boolean(token)
}

export async function wxLogin(): Promise<string> {
  const loginRes = await Taro.login()
  if (!loginRes.code) {
    throw new Error('微信登录失败，请重试')
  }

  const authResult = await wechatLogin(loginRes.code)
  if (!authResult.token) {
    throw new Error('登录凭证获取失败')
  }

  login(authResult.token)
  return authResult.token
}

export async function requireLogin(): Promise<string> {
  const token = Taro.getStorageSync<string>(TOKEN_KEY)
  if (token) {
    return token
  }

  return wxLogin()
}
