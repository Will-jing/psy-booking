import { Prisma, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface UpdateCategoryBody {
  name?: string
  description?: string
  sortOrder?: number
}

async function getIdFromContext(context: RouteContext): Promise<string> {
  const params = await context.params
  return params.id
}

function parseSortOrder(value: unknown): number | null {
  const parsed = Number(value)
  if (!Number.isInteger(parsed)) {
    return null
  }

  return parsed
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Script category update auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可更新话术分类', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少分类 id', 'INVALID_PARAMS', 400)
    }

    const body = (await request.json()) as Partial<UpdateCategoryBody>
    const updateData: {
      name?: string
      description?: string | null
      sortOrder?: number
    } = {}

    if (typeof body.name !== 'undefined') {
      const name = body.name.trim()
      if (!name) {
        return error('name 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.name = name
    }

    if (typeof body.description !== 'undefined') {
      const description = body.description.trim()
      updateData.description = description || null
    }

    if (typeof body.sortOrder !== 'undefined') {
      const sortOrder = parseSortOrder(body.sortOrder)
      if (sortOrder === null) {
        return error('sortOrder 必须是整数', 'INVALID_PARAMS', 400)
      }
      updateData.sortOrder = sortOrder
    }

    if (Object.keys(updateData).length === 0) {
      return error('至少提供一个可更新字段', 'INVALID_PARAMS', 400)
    }

    const existingCategory = await prisma.scriptCategory.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!existingCategory) {
      return error('话术分类不存在', 'SCRIPT_CATEGORY_NOT_FOUND', 404)
    }

    const updatedCategory = await prisma.scriptCategory.update({
      where: { id },
      data: updateData,
    })

    return success(updatedCategory)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Script category update conflict:', err)
      return error('分类名称已存在', 'CONFLICT', 409)
    }

    console.error('Script category update route failed:', err)
    return error('更新话术分类失败，请稍后重试', 'UPDATE_SCRIPT_CATEGORY_FAILED', 500)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Script category delete auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可删除话术分类', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少分类 id', 'INVALID_PARAMS', 400)
    }

    const category = await prisma.scriptCategory.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!category) {
      return error('话术分类不存在', 'SCRIPT_CATEGORY_NOT_FOUND', 404)
    }

    const templateCount = await prisma.scriptTemplate.count({
      where: { categoryId: id },
    })

    if (templateCount > 0) {
      return error('该分类下存在话术模板，无法删除', 'SCRIPT_CATEGORY_HAS_TEMPLATES', 400)
    }

    const deletedCategory = await prisma.scriptCategory.delete({
      where: { id },
    })

    return success(deletedCategory)
  } catch (err) {
    console.error('Script category delete route failed:', err)
    return error('删除话术分类失败，请稍后重试', 'DELETE_SCRIPT_CATEGORY_FAILED', 500)
  }
}
