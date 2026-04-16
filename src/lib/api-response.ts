export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
  code?: string
  pagination?: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

export function success<T>(data: T, pagination?: ApiResponse['pagination']): Response
export function success<T>(data: T, pagination?: ApiResponse['pagination']): Response {
  const payload: ApiResponse<T> = {
    success: true,
    data,
  }

  if (pagination) {
    payload.pagination = pagination
  }

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}

export function error(message: string, code?: string, status?: number): Response
export function error(message: string, code = 'BAD_REQUEST', status = 400): Response {
  const payload: ApiResponse = {
    success: false,
    error: message,
    code,
  }

  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}
