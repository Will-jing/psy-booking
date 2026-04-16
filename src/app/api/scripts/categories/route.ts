import { Prisma, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface CreateCategoryBody {
  name: string
  description?: string
  sortOrder?: number
}

function parseSortOrder(value: unknown): number | null {
  if (typeof value === 'undefined') {
    return 0
  }

  const parsed = Number(value)
  if (!Number.isInteger(parsed)) {
    return null
  }

  return parsed
}

export async function GET(request: Request): Promise<Response> {
  try {
    try {
      await requireAuth(request)
    } catch (authError) {
      console.error('Script categories list auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const categories = await prisma.scriptCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    })

    return success(categories)
  } catch (err) {
    console.error('Script categories list route failed:', err)
    return error('获取话术分类失败，请稍后重试', 'GET_SCRIPT_CATEGORIES_FAILED', 500)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Script category create auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可创建话术分类', 'FORBIDDEN', 403)
    }

    const body = (await request.json()) as Partial<CreateCategoryBody>
    const name = body.name?.trim()
    const description =
      typeof body.description === 'string' ? body.description.trim() || null : null
    const sortOrder = parseSortOrder(body.sortOrder)

    if (!name) {
      return error('name 不能为空', 'INVALID_PARAMS', 400)
    }

    if (sortOrder === null) {
      return error('sortOrder 必须是整数', 'INVALID_PARAMS', 400)
    }

    const category = await prisma.scriptCategory.create({
      data: {
        name,
        description,
        sortOrder,
      },
    })

    return success(category)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Script category create conflict:', err)
      return error('分类名称已存在', 'CONFLICT', 409)
    }

    console.error('Script category create route failed:', err)
    return error('创建话术分类失败，请稍后重试', 'CREATE_SCRIPT_CATEGORY_FAILED', 500)
  }
}
