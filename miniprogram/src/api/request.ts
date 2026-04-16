import Taro from '@tarojs/taro'

const TOKEN_KEY = 'token'
const DEFAULT_BASE_URL = 'http://localhost:3000/api'
const baseUrl = process.env.TARO_APP_API_BASE_URL || DEFAULT_BASE_URL

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'
type RequestData = Record<string, unknown> | string | ArrayBuffer | undefined

interface ApiEnvelope<T> {
  code: number
  message?: string
  data: T
}

interface RequestOptions {
  header?: Record<string, string>
}

class RequestError extends Error {
  public readonly handled: boolean

  constructor(message: string, handled = false) {
    super(message)
    this.name = 'RequestError'
    this.handled = handled
  }
}

function isApiEnvelope<T>(value: unknown): value is ApiEnvelope<T> {
  if (!value || typeof value !== 'object') {
    return false
  }

  return 'code' in value
}

function showErrorToast(message: string) {
  Taro.showToast({
    title: message,
    icon: 'none'
  })
}

function handleUnauthorized() {
  Taro.removeStorageSync(TOKEN_KEY)
  Taro.reLaunch({
    url: '/pages/index/index'
  })
}

async function request<T>(
  method: HttpMethod,
  url: string,
  data?: RequestData,
  options: RequestOptions = {}
): Promise<T> {
  const token = Taro.getStorageSync<string>(TOKEN_KEY)
  const header: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.header || {})
  }

  if (token) {
    header.Authorization = `Bearer ${token}`
  }

  try {
    const response = await Taro.request<ApiEnvelope<T> | T>({
      url: `${baseUrl}${url}`,
      method,
      data,
      header
    })

    if (response.statusCode === 401) {
      handleUnauthorized()
      throw new RequestError('登录状态已失效，请重新登录', true)
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      const message = `请求失败 (${response.statusCode})`
      showErrorToast(message)
      throw new RequestError(message, true)
    }

    const responseData = response.data
    if (isApiEnvelope<T>(responseData)) {
      if (responseData.code === 401) {
        handleUnauthorized()
        throw new RequestError(responseData.message || '登录状态已失效，请重新登录', true)
      }

      if (responseData.code !== 0) {
        const message = responseData.message || '请求失败'
        showErrorToast(message)
        throw new RequestError(message, true)
      }

      return responseData.data
    }

    return responseData as T
  } catch (error) {
    if (error instanceof RequestError) {
      if (!error.handled) {
        showErrorToast(error.message)
      }
      throw error
    }

    const message = error instanceof Error ? error.message : '网络请求异常'
    showErrorToast(message)
    throw new RequestError(message, true)
  }
}

export function get<T>(url: string, data?: RequestData, options?: RequestOptions) {
  return request<T>('GET', url, data, options)
}

export function post<T>(url: string, data?: RequestData, options?: RequestOptions) {
  return request<T>('POST', url, data, options)
}

export function put<T>(url: string, data?: RequestData, options?: RequestOptions) {
  return request<T>('PUT', url, data, options)
}

export function del<T>(url: string, data?: RequestData, options?: RequestOptions) {
  return request<T>('DELETE', url, data, options)
}
