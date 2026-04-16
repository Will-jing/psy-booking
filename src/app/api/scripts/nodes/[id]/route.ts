import { Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'
import { detectCycle } from '@/lib/script-tree'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface UpdateNodeBody {
  trigger?: string
  response?: string
  parentId?: string | null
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
      console.error('Script node update auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN && authUser.role !== Role.COUNSELOR) {
      return error('仅管理员或咨询师可更新节点', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少节点 id', 'INVALID_PARAMS', 400)
    }

    const existingNode = await prisma.scriptNode.findUnique({
      where: { id },
      select: {
        id: true,
        templateId: true,
        parentId: true,
      },
    })

    if (!existingNode) {
      return error('节点不存在', 'SCRIPT_NODE_NOT_FOUND', 404)
    }

    const body = (await request.json()) as Partial<UpdateNodeBody>
    const updateData: {
      trigger?: string
      response?: string
      parentId?: string | null
      sortOrder?: number
    } = {}

    if (typeof body.trigger !== 'undefined') {
      const trigger = body.trigger.trim()
      if (!trigger) {
        return error('trigger 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.trigger = trigger
    }

    if (typeof body.response !== 'undefined') {
      const responseText = body.response.trim()
      if (!responseText) {
        return error('response 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.response = responseText
    }

    if (typeof body.sortOrder !== 'undefined') {
      const sortOrder = parseSortOrder(body.sortOrder)
      if (sortOrder === null) {
        return error('sortOrder 必须是整数', 'INVALID_PARAMS', 400)
      }
      updateData.sortOrder = sortOrder
    }

    if (Object.prototype.hasOwnProperty.call(body, 'parentId')) {
      if (body.parentId === null) {
        updateData.parentId = null
      } else if (typeof body.parentId === 'string') {
        const parentId = body.parentId.trim()
        if (!parentId) {
          updateData.parentId = null
        } else {
          updateData.parentId = parentId
        }
      } else {
        return error('parentId 必须是字符串或 null', 'INVALID_PARAMS', 400)
      }
    }

    if (Object.keys(updateData).length === 0) {
      return error('至少提供一个可更新字段', 'INVALID_PARAMS', 400)
    }

    if (typeof updateData.parentId !== 'undefined' && updateData.parentId !== null) {
      if (updateData.parentId === id) {
        return error('parentId 不能指向自身', 'INVALID_PARAMS', 400)
      }

      const nodes = await prisma.scriptNode.findMany({
        where: { templateId: existingNode.templateId },
        select: {
          id: true,
          templateId: true,
          parentId: true,
          trigger: true,
          response: true,
          sortOrder: true,
          createdAt: true,
        },
      })

      const newParent = nodes.find((node) => node.id === updateData.parentId)
      if (!newParent) {
        return error('parentId 对应节点不存在', 'SCRIPT_NODE_NOT_FOUND', 404)
      }

      if (detectCycle(nodes, id, updateData.parentId)) {
        return error('节点父子关系存在环，无法更新', 'SCRIPT_NODE_CYCLE_DETECTED', 400)
      }
    }

    const updatedNode = await prisma.scriptNode.update({
      where: { id },
      data: updateData,
    })

    return success(updatedNode)
  } catch (err) {
    console.error('Script node update route failed:', err)
    return error('更新节点失败，请稍后重试', 'UPDATE_SCRIPT_NODE_FAILED', 500)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Script node delete auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN && authUser.role !== Role.COUNSELOR) {
      return error('仅管理员或咨询师可删除节点', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少节点 id', 'INVALID_PARAMS', 400)
    }

    const existingNode = await prisma.scriptNode.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!existingNode) {
      return error('节点不存在', 'SCRIPT_NODE_NOT_FOUND', 404)
    }

    const deletedNode = await prisma.scriptNode.delete({
      where: { id },
    })

    return success(deletedNode)
  } catch (err) {
    console.error('Script node delete route failed:', err)
    return error('删除节点失败，请稍后重试', 'DELETE_SCRIPT_NODE_FAILED', 500)
  }
}
