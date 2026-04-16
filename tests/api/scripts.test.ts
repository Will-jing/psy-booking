import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createTestScriptCategory,
  createTestScriptNode,
  createTestScriptTemplate,
} from '../helpers/setup'

const mocked = vi.hoisted(() => {
  class AuthError extends Error {
    code: string
    status: number

    constructor(message: string, code: string, status: number) {
      super(message)
      this.name = 'AuthError'
      this.code = code
      this.status = status
    }
  }

  class PrismaClientKnownRequestError extends Error {
    code: string

    constructor(message: string, options: { code: string }) {
      super(message)
      this.code = options.code
    }
  }

  return {
    Role: {
      VISITOR: 'VISITOR',
      COUNSELOR: 'COUNSELOR',
      ADMIN: 'ADMIN',
    },
    AuthError,
    PrismaClientKnownRequestError,
    prismaMock: {
      $transaction: vi.fn(),
      scriptCategory: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      scriptTemplate: {
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      scriptNode: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    },
    requireAuthMock: vi.fn(),
  }
})

vi.mock('@prisma/client', () => ({
  Role: mocked.Role,
  Prisma: {
    PrismaClientKnownRequestError: mocked.PrismaClientKnownRequestError,
  },
}))

vi.mock('@/lib/prisma', () => ({
  prisma: mocked.prismaMock,
}))

vi.mock('@/lib/auth', () => ({
  AuthError: mocked.AuthError,
  requireAuth: mocked.requireAuthMock,
}))

import { GET as listCategories, POST as createCategory } from '@/app/api/scripts/categories/route'
import { PUT as updateCategory, DELETE as deleteCategory } from '@/app/api/scripts/categories/[id]/route'
import { GET as listTemplates, POST as createTemplate } from '@/app/api/scripts/templates/route'
import { GET as getNodeTree, POST as createNode } from '@/app/api/scripts/templates/[id]/nodes/route'
import { PUT as updateNode } from '@/app/api/scripts/nodes/[id]/route'

function buildRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe('Scripts API integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocked.prismaMock.$transaction.mockResolvedValue([0, []])
  })

  it('分类列表查询成功', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '来访者',
    })
    mocked.prismaMock.scriptCategory.findMany.mockResolvedValue([
      {
        ...createTestScriptCategory({ id: 'cat-1', name: '焦虑' }),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ])

    const response = await listCategories(buildRequest('http://localhost/api/scripts/categories', 'GET'))
    const payload = (await response.json()) as { success: boolean; data: Array<{ id: string }> }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data).toHaveLength(1)
    expect(payload.data[0]?.id).toBe('cat-1')
  })

  it('分类 CRUD（管理员）', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.scriptCategory.create.mockResolvedValue({
      ...createTestScriptCategory({ id: 'cat-2', name: '抑郁' }),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    })
    mocked.prismaMock.scriptCategory.findUnique
      .mockResolvedValueOnce({ id: 'cat-2' })
      .mockResolvedValueOnce({ id: 'cat-2' })
    mocked.prismaMock.scriptCategory.update.mockResolvedValue({
      ...createTestScriptCategory({ id: 'cat-2', name: '重度抑郁' }),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    })
    mocked.prismaMock.scriptTemplate.count.mockResolvedValue(0)
    mocked.prismaMock.scriptCategory.delete.mockResolvedValue({
      ...createTestScriptCategory({ id: 'cat-2', name: '重度抑郁' }),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    })

    const createResponse = await createCategory(
      buildRequest('http://localhost/api/scripts/categories', 'POST', {
        name: '抑郁',
        description: '抑郁咨询',
        sortOrder: 1,
      }),
    )
    const createPayload = (await createResponse.json()) as { success: boolean; data: { id: string } }
    expect(createResponse.status).toBe(200)
    expect(createPayload.success).toBe(true)
    expect(createPayload.data.id).toBe('cat-2')

    const updateResponse = await updateCategory(
      buildRequest('http://localhost/api/scripts/categories/cat-2', 'PUT', {
        name: '重度抑郁',
      }),
      { params: { id: 'cat-2' } },
    )
    const updatePayload = (await updateResponse.json()) as {
      success: boolean
      data: { id: string; name: string }
    }
    expect(updateResponse.status).toBe(200)
    expect(updatePayload.success).toBe(true)
    expect(updatePayload.data.name).toBe('重度抑郁')

    const deleteResponse = await deleteCategory(
      buildRequest('http://localhost/api/scripts/categories/cat-2', 'DELETE'),
      { params: { id: 'cat-2' } },
    )
    const deletePayload = (await deleteResponse.json()) as { success: boolean; data: { id: string } }
    expect(deleteResponse.status).toBe(200)
    expect(deletePayload.success).toBe(true)
    expect(deletePayload.data.id).toBe('cat-2')
  })

  it('分类创建权限检查', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '来访者',
    })

    const response = await createCategory(
      buildRequest('http://localhost/api/scripts/categories', 'POST', {
        name: '家庭关系',
      }),
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(403)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('FORBIDDEN')
  })

  it('模板创建和查询', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'counselor-1',
      role: mocked.Role.COUNSELOR,
      name: '咨询师',
    })
    mocked.prismaMock.scriptCategory.findUnique.mockResolvedValue({
      id: 'cat-1',
    })
    mocked.prismaMock.scriptTemplate.create.mockResolvedValue({
      ...createTestScriptTemplate({ id: 'tpl-1', categoryId: 'cat-1' }),
      viewCount: 0,
      useCount: 0,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      category: {
        name: '焦虑',
      },
      _count: {
        nodes: 0,
      },
    })

    const createResponse = await createTemplate(
      buildRequest('http://localhost/api/scripts/templates', 'POST', {
        categoryId: 'cat-1',
        title: '焦虑初诊模板',
        content: '先评估最近睡眠和食欲变化',
        tags: ['焦虑', '初诊'],
      }),
    )
    const createPayload = (await createResponse.json()) as {
      success: boolean
      data: { id: string; categoryName: string }
    }
    expect(createResponse.status).toBe(200)
    expect(createPayload.success).toBe(true)
    expect(createPayload.data.id).toBe('tpl-1')
    expect(createPayload.data.categoryName).toBe('焦虑')

    mocked.prismaMock.$transaction.mockResolvedValue([
      1,
      [
        {
          ...createTestScriptTemplate({ id: 'tpl-1', categoryId: 'cat-1' }),
          viewCount: 2,
          useCount: 1,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
          category: {
            name: '焦虑',
          },
          _count: {
            nodes: 2,
          },
        },
      ],
    ])

    const listResponse = await listTemplates(
      buildRequest(
        'http://localhost/api/scripts/templates?page=1&pageSize=10&keyword=%E7%84%A6%E8%99%91',
        'GET',
      ),
    )
    const listPayload = (await listResponse.json()) as {
      success: boolean
      data: Array<{ id: string; categoryName: string; nodeCount: number }>
      pagination: { total: number }
    }

    expect(listResponse.status).toBe(200)
    expect(listPayload.success).toBe(true)
    expect(listPayload.pagination.total).toBe(1)
    expect(listPayload.data[0]).toMatchObject({
      id: 'tpl-1',
      categoryName: '焦虑',
      nodeCount: 2,
    })
  })

  it('节点树操作（新增节点 + 查询树）', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'counselor-1',
      role: mocked.Role.COUNSELOR,
      name: '咨询师',
    })
    mocked.prismaMock.scriptTemplate.findUnique
      .mockResolvedValueOnce({ id: 'tpl-1' })
      .mockResolvedValueOnce({ id: 'tpl-1' })
    mocked.prismaMock.scriptNode.findFirst.mockResolvedValue({ id: 'node-root' })
    mocked.prismaMock.scriptNode.create.mockResolvedValue({
      ...createTestScriptNode({
        id: 'node-child',
        templateId: 'tpl-1',
        parentId: 'node-root',
        trigger: '继续',
        response: '可以展开说说吗？',
        sortOrder: 1,
      }),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    })

    const createResponse = await createNode(
      buildRequest('http://localhost/api/scripts/templates/tpl-1/nodes', 'POST', {
        parentId: 'node-root',
        trigger: '继续',
        response: '可以展开说说吗？',
        sortOrder: 1,
      }),
      { params: { id: 'tpl-1' } },
    )
    const createPayload = (await createResponse.json()) as { success: boolean; data: { id: string } }
    expect(createResponse.status).toBe(200)
    expect(createPayload.success).toBe(true)
    expect(createPayload.data.id).toBe('node-child')

    mocked.prismaMock.scriptNode.findMany.mockResolvedValue([
      {
        ...createTestScriptNode({
          id: 'node-root',
          templateId: 'tpl-1',
          parentId: null,
          trigger: '开场',
          response: '欢迎来到本次咨询',
          sortOrder: 0,
        }),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      {
        ...createTestScriptNode({
          id: 'node-child',
          templateId: 'tpl-1',
          parentId: 'node-root',
          trigger: '继续',
          response: '可以展开说说吗？',
          sortOrder: 1,
        }),
        createdAt: new Date('2026-01-01T00:01:00.000Z'),
        updatedAt: new Date('2026-01-01T00:01:00.000Z'),
      },
    ])

    const treeResponse = await getNodeTree(
      buildRequest('http://localhost/api/scripts/templates/tpl-1/nodes', 'GET'),
      { params: { id: 'tpl-1' } },
    )
    const treePayload = (await treeResponse.json()) as {
      success: boolean
      data: Array<{ id: string; children: Array<{ id: string }> }>
    }

    expect(treeResponse.status).toBe(200)
    expect(treePayload.success).toBe(true)
    expect(treePayload.data).toHaveLength(1)
    expect(treePayload.data[0]?.id).toBe('node-root')
    expect(treePayload.data[0]?.children[0]?.id).toBe('node-child')
  })

  it('防环检测', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'counselor-1',
      role: mocked.Role.COUNSELOR,
      name: '咨询师',
    })
    mocked.prismaMock.scriptNode.findUnique.mockResolvedValue({
      id: 'node-1',
      templateId: 'tpl-1',
      parentId: 'node-2',
    })
    mocked.prismaMock.scriptNode.findMany.mockResolvedValue([
      {
        ...createTestScriptNode({
          id: 'node-1',
          templateId: 'tpl-1',
          parentId: 'node-2',
          trigger: 'A',
          response: 'A',
        }),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      {
        ...createTestScriptNode({
          id: 'node-2',
          templateId: 'tpl-1',
          parentId: 'node-3',
          trigger: 'B',
          response: 'B',
        }),
        createdAt: new Date('2026-01-01T00:01:00.000Z'),
      },
      {
        ...createTestScriptNode({
          id: 'node-3',
          templateId: 'tpl-1',
          parentId: 'node-1',
          trigger: 'C',
          response: 'C',
        }),
        createdAt: new Date('2026-01-01T00:02:00.000Z'),
      },
    ])

    const response = await updateNode(
      buildRequest('http://localhost/api/scripts/nodes/node-1', 'PUT', {
        parentId: 'node-3',
      }),
      { params: { id: 'node-1' } },
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(400)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('SCRIPT_NODE_CYCLE_DETECTED')
    expect(mocked.prismaMock.scriptNode.update).not.toHaveBeenCalled()
  })
})
