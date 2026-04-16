import { Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'
import { buildTree } from '@/lib/script-tree'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface CreateNodeBody {
  parentId?: string
  trigger: string
  response: string
  sortOrder?: number
}

async function getTemplateIdFromContext(context: RouteContext): Promise<string> {
  const params = await context.params
  return params.id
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

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    try {
      await requireAuth(request)
    } catch (authError) {
      console.error('Script node tree auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const templateId = await getTemplateIdFromContext(context)
    if (!templateId) {
      return error('缺少模板 id', 'INVALID_PARAMS', 400)
    }

    const template = await prisma.scriptTemplate.findUnique({
      where: { id: templateId },
      select: { id: true },
    })

    if (!template) {
      return error('话术模板不存在', 'SCRIPT_TEMPLATE_NOT_FOUND', 404)
    }

    const nodes = await prisma.scriptNode.findMany({
      where: { templateId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    })

    return success(buildTree(nodes))
  } catch (err) {
    console.error('Script node tree route failed:', err)
    return error('获取节点树失败，请稍后重试', 'GET_SCRIPT_NODE_TREE_FAILED', 500)
  }
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Script node create auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN && authUser.role !== Role.COUNSELOR) {
      return error('仅管理员或咨询师可添加节点', 'FORBIDDEN', 403)
    }

    const templateId = await getTemplateIdFromContext(context)
    if (!templateId) {
      return error('缺少模板 id', 'INVALID_PARAMS', 400)
    }

    const template = await prisma.scriptTemplate.findUnique({
      where: { id: templateId },
      select: { id: true },
    })

    if (!template) {
      return error('话术模板不存在', 'SCRIPT_TEMPLATE_NOT_FOUND', 404)
    }

    const body = (await request.json()) as Partial<CreateNodeBody>
    const trigger = body.trigger?.trim()
    const responseText = body.response?.trim()
    const parentId = body.parentId?.trim()
    const sortOrder = parseSortOrder(body.sortOrder)

    if (!trigger || !responseText) {
      return error('trigger、response 为必填字段', 'INVALID_PARAMS', 400)
    }

    if (sortOrder === null) {
      return error('sortOrder 必须是整数', 'INVALID_PARAMS', 400)
    }

    if (parentId) {
      const parentNode = await prisma.scriptNode.findFirst({
        where: {
          id: parentId,
          templateId,
        },
        select: { id: true },
      })

      if (!parentNode) {
        return error('parentId 对应节点不存在', 'SCRIPT_NODE_NOT_FOUND', 404)
      }
    }

    const createdNode = await prisma.scriptNode.create({
      data: {
        templateId,
        parentId: parentId || null,
        trigger,
        response: responseText,
        sortOrder,
      },
    })

    return success(createdNode)
  } catch (err) {
    console.error('Script node create route failed:', err)
    return error('新增节点失败，请稍后重试', 'CREATE_SCRIPT_NODE_FAILED', 500)
  }
}
