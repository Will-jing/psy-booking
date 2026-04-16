import { Prisma, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'
import { buildTree } from '@/lib/script-tree'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface UpdateTemplateBody {
  categoryId?: string
  title?: string
  content?: string
  tags?: string[]
}

async function getIdFromContext(context: RouteContext): Promise<string> {
  const params = await context.params
  return params.id
}

function parseTags(value: unknown): string[] | null {
  if (typeof value === 'undefined') {
    return null
  }

  if (!Array.isArray(value)) {
    return null
  }

  const tags = value
    .map((tag) => (typeof tag === 'string' ? tag.trim() : ''))
    .filter((tag) => tag.length > 0)

  return Array.from(new Set(tags))
}

function deserializeTags(tags: string): string[] {
  try {
    const parsed = JSON.parse(tags)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    try {
      await requireAuth(request)
    } catch (authError) {
      console.error('Script template detail auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少模板 id', 'INVALID_PARAMS', 400)
    }

    const template = await prisma.scriptTemplate.update({
      where: { id },
      data: {
        viewCount: {
          increment: 1,
        },
      },
      select: {
        id: true,
        categoryId: true,
        title: true,
        content: true,
        tags: true,
        viewCount: true,
        useCount: true,
        createdAt: true,
        updatedAt: true,
        category: {
          select: {
            id: true,
            name: true,
            description: true,
            sortOrder: true,
          },
        },
        nodes: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    })

    const nodeTree = buildTree(template.nodes)

    return success({
      ...template,
      tags: deserializeTags(template.tags),
      nodeTree,
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return error('话术模板不存在', 'SCRIPT_TEMPLATE_NOT_FOUND', 404)
    }

    console.error('Script template detail route failed:', err)
    return error('获取话术模板详情失败，请稍后重试', 'GET_SCRIPT_TEMPLATE_DETAIL_FAILED', 500)
  }
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Script template update auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN && authUser.role !== Role.COUNSELOR) {
      return error('仅管理员或咨询师可更新话术模板', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少模板 id', 'INVALID_PARAMS', 400)
    }

    const body = (await request.json()) as Partial<UpdateTemplateBody>
    const updateData: {
      categoryId?: string
      title?: string
      content?: string
      tags?: string
    } = {}

    if (typeof body.categoryId !== 'undefined') {
      const categoryId = body.categoryId.trim()
      if (!categoryId) {
        return error('categoryId 不能为空', 'INVALID_PARAMS', 400)
      }

      const category = await prisma.scriptCategory.findUnique({
        where: { id: categoryId },
        select: { id: true },
      })

      if (!category) {
        return error('话术分类不存在', 'SCRIPT_CATEGORY_NOT_FOUND', 404)
      }

      updateData.categoryId = categoryId
    }

    if (typeof body.title !== 'undefined') {
      const title = body.title.trim()
      if (!title) {
        return error('title 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.title = title
    }

    if (typeof body.content !== 'undefined') {
      const content = body.content.trim()
      if (!content) {
        return error('content 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.content = content
    }

    if (typeof body.tags !== 'undefined') {
      const tags = parseTags(body.tags)
      if (tags === null) {
        return error('tags 必须是字符串数组', 'INVALID_PARAMS', 400)
      }
      updateData.tags = JSON.stringify(tags)
    }

    if (Object.keys(updateData).length === 0) {
      return error('至少提供一个可更新字段', 'INVALID_PARAMS', 400)
    }

    const existingTemplate = await prisma.scriptTemplate.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!existingTemplate) {
      return error('话术模板不存在', 'SCRIPT_TEMPLATE_NOT_FOUND', 404)
    }

    const updatedTemplate = await prisma.scriptTemplate.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        categoryId: true,
        title: true,
        content: true,
        tags: true,
        viewCount: true,
        useCount: true,
        createdAt: true,
        updatedAt: true,
        category: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    return success({
      ...updatedTemplate,
      tags: deserializeTags(updatedTemplate.tags),
    })
  } catch (err) {
    console.error('Script template update route failed:', err)
    return error('更新话术模板失败，请稍后重试', 'UPDATE_SCRIPT_TEMPLATE_FAILED', 500)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Script template delete auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可删除话术模板', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少模板 id', 'INVALID_PARAMS', 400)
    }

    const existingTemplate = await prisma.scriptTemplate.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!existingTemplate) {
      return error('话术模板不存在', 'SCRIPT_TEMPLATE_NOT_FOUND', 404)
    }

    const deletedTemplate = await prisma.scriptTemplate.delete({
      where: { id },
    })

    return success(deletedTemplate)
  } catch (err) {
    console.error('Script template delete route failed:', err)
    return error('删除话术模板失败，请稍后重试', 'DELETE_SCRIPT_TEMPLATE_FAILED', 500)
  }
}
