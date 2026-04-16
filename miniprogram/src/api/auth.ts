import Taro from '@tarojs/taro'

import { get, post } from './request'

const TOKEN_KEY = 'token'

export interface LoginResult {
  token: string
}

export interface UserInfo {
  id: string
  nickname?: string
  avatar?: string
  phone?: string
  [key: string]: unknown
}

export function wechatLogin(code: string) {
  return post<LoginResult>('/auth/wechat-login', { code })
}

export function getMe() {
  return get<UserInfo>('/auth/me')
}

export function login(token: string) {
  Taro.setStorageSync(TOKEN_KEY, token)
}
