import { success } from '@/lib/api-response'
import { appendSetCookie, buildClearAuthCookie } from '@/lib/cookie'

export async function POST(): Promise<Response> {
  const response = success({ loggedOut: true })
  appendSetCookie(response, buildClearAuthCookie())
  return response
}
