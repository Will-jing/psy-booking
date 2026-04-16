import { Prisma, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

const DEFAULT_PAGE = 1
const DEFAULT_PAGE_SIZE = 10
const MAX_PAGE_SIZE = 100

interface CreateTemplateBody {
  categoryId: string
  title: string
  content: string
  tags?: string[]
}

function parsePositiveInt(value: string | null, fallback: number): number {
  if (!value) {
    return fallback
  }

  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback
  }

  return parsed
}

function parseTags(value: unknown): string[] | null {
  if (typeof value === 'undefined') {
    return []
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

export async function GET(request: Request): Promise<Response> {
  try {
    try {
      await requireAuth(request)
    } catch (authError) {
      console.error('Script templates list auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const { searchParams } = new URL(request.url)
    const page = parsePositiveInt(searchParams.get('page'), DEFAULT_PAGE)
    const rawPageSize = parsePositiveInt(searchParams.get('pageSize'), DEFAULT_PAGE_SIZE)
    const pageSize = Math.min(rawPageSize, MAX_PAGE_SIZE)
    const categoryId = searchParams.get('categoryId')?.trim()
    const keyword = searchParams.get('keyword')?.trim()

    const where: Prisma.ScriptTemplateWhereInput = {}

    if (categoryId) {
      where.categoryId = categoryId
    }

    if (keyword) {
      where.OR = [
        {
          title: {
            contains: keyword,
          },
        },
        {
          tags: {
            contains: keyword,
          },
        },
      ]
    }

    const [total, templates] = await prisma.$transaction([
      prisma.scriptTemplate.count({ where }),
      prisma.scriptTemplate.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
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
              name: true,
            },
          },
          _count: {
            select: {
              nodes: true,
            },
          },
        },
      }),
    ])

    const data = templates.map((template) => ({
      ...template,
      tags: deserializeTags(template.tags),
      categoryName: template.category.name,
      nodeCount: template._count.nodes,
    }))

    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize)
    return success(data, {
      page,
      pageSize,
      total,
      totalPages,
    })
  } catch (err) {
    console.error('Script templates list route failed:', err)
    return error('获取话术模板列表失败，请稍后重试', 'GET_SCRIPT_TEMPLATES_FAILED', 500)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Script template create auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN && authUser.role !== Role.COUNSELOR) {
      return error('仅管理员或咨询师可创建话术模板', 'FORBIDDEN', 403)
    }

    const body = (await request.json()) as Partial<CreateTemplateBody>
    const categoryId = body.categoryId?.trim()
    const title = body.title?.trim()
    const content = body.content?.trim()
    const tags = parseTags(body.tags)

    if (!categoryId || !title || !content) {
      return error('categoryId、title、content 为必填字段', 'INVALID_PARAMS', 400)
    }

    if (tags === null) {
      return error('tags 必须是字符串数组', 'INVALID_PARAMS', 400)
    }

    const category = await prisma.scriptCategory.findUnique({
      where: { id: categoryId },
      select: { id: true },
    })

    if (!category) {
      return error('话术分类不存在', 'SCRIPT_CATEGORY_NOT_FOUND', 404)
    }

    const createdTemplate = await prisma.scriptTemplate.create({
      data: {
        categoryId,
        title,
        content,
        tags: JSON.stringify(tags),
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
            name: true,
          },
        },
        _count: {
          select: {
            nodes: true,
          },
        },
      },
    })

    return success({
      ...createdTemplate,
      tags: deserializeTags(createdTemplate.tags),
      categoryName: createdTemplate.category.name,
      nodeCount: createdTemplate._count.nodes,
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      console.error('Script template create foreign key failed:', err)
      return error('话术分类不存在', 'SCRIPT_CATEGORY_NOT_FOUND', 404)
    }

    console.error('Script template create route failed:', err)
    return error('创建话术模板失败，请稍后重试', 'CREATE_SCRIPT_TEMPLATE_FAILED', 500)
  }
}
