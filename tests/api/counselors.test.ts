import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestCounselor, createTestUser } from '../helpers/setup'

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

  return {
    Role: {
      VISITOR: 'VISITOR',
      COUNSELOR: 'COUNSELOR',
      ADMIN: 'ADMIN',
    },
    CounselorStatus: {
      ACTIVE: 'ACTIVE',
      INACTIVE: 'INACTIVE',
    },
    AuthError,
    prismaMock: {
      $transaction: vi.fn(),
      counselor: {
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
    },
    requireAuthMock: vi.fn(),
    hashPasswordMock: vi.fn(),
  }
})

vi.mock('@prisma/client', () => ({
  Role: mocked.Role,
  CounselorStatus: mocked.CounselorStatus,
  Prisma: {
    PrismaClientKnownRequestError: class PrismaClientKnownRequestError extends Error {
      code: string
      constructor(message: string, options: { code: string }) {
        super(message)
        this.code = options.code
      }
    },
  },
}))

vi.mock('@/lib/prisma', () => ({
  prisma: mocked.prismaMock,
}))

vi.mock('@/lib/auth', () => ({
  AuthError: mocked.AuthError,
  requireAuth: mocked.requireAuthMock,
  hashPassword: mocked.hashPasswordMock,
}))

import { GET as listCounselors, POST as createCounselor } from '@/app/api/counselors/route'
import { GET as getCounselorDetail, PUT as updateCounselor } from '@/app/api/counselors/[id]/route'

function buildRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe('Counselors API integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('获取咨询师列表（分页、搜索）', async () => {
    mocked.prismaMock.$transaction.mockResolvedValue([
      1,
      [
        {
          ...createTestCounselor(),
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-02T00:00:00.000Z'),
          user: {
            id: 'user-counselor-1',
            name: '王老师',
            avatar: null,
          },
        },
      ],
    ])

    const response = await listCounselors(
      buildRequest(
        'http://localhost/api/counselors?page=2&pageSize=5&keyword=%E7%84%A6%E8%99%91&status=ACTIVE',
        'GET',
      ),
    )
    const payload = (await response.json()) as {
      success: boolean
      data: Array<{ id: string }>
      pagination: { page: number; pageSize: number; total: number; totalPages: number }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data).toHaveLength(1)
    expect(payload.pagination).toEqual({
      page: 2,
      pageSize: 5,
      total: 1,
      totalPages: 1,
    })
    expect(mocked.prismaMock.counselor.count).toHaveBeenCalled()
    expect(mocked.prismaMock.counselor.findMany).toHaveBeenCalled()
  })

  it('创建咨询师（权限检查）- 非管理员拒绝', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '普通用户',
    })

    const response = await createCounselor(
      buildRequest('http://localhost/api/counselors', 'POST', {
        name: '李老师',
        email: 'li@example.com',
        password: '12345678',
        title: '国家二级心理咨询师',
        specialty: '情绪管理',
        bio: '测试简介',
        pricePerSession: 28000,
      }),
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(403)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('FORBIDDEN')
  })

  it('创建咨询师（管理员成功）', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.hashPasswordMock.mockResolvedValue('hashed-password')

    const txUserCreate = vi.fn().mockResolvedValue(createTestUser({ id: 'new-user-1' }))
    const txCounselorCreate = vi.fn().mockResolvedValue({
      ...createTestCounselor({ id: 'new-counselor-1', userId: 'new-user-1' }),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      user: {
        id: 'new-user-1',
        name: '李老师',
        avatar: null,
        email: 'li@example.com',
        phone: '13800138000',
      },
    })

    mocked.prismaMock.$transaction.mockImplementation(async (input: unknown) => {
      if (typeof input === 'function') {
        return input({
          user: { create: txUserCreate },
          counselor: { create: txCounselorCreate },
        })
      }
      return [0, []]
    })

    const response = await createCounselor(
      buildRequest('http://localhost/api/counselors', 'POST', {
        name: '李老师',
        email: 'li@example.com',
        password: '12345678',
        phone: '13800138000',
        title: '国家二级心理咨询师',
        specialty: '情绪管理',
        bio: '测试简介',
        pricePerSession: 28000,
      }),
    )
    const payload = (await response.json()) as { success: boolean; data: { id: string } }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('new-counselor-1')
    expect(mocked.hashPasswordMock).toHaveBeenCalledWith('12345678')
  })

  it('获取咨询师详情', async () => {
    mocked.prismaMock.counselor.findUnique.mockResolvedValue({
      ...createTestCounselor({ id: 'c-100' }),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      user: {
        id: 'user-counselor-1',
        name: '王老师',
        avatar: null,
        email: 'wang@example.com',
        phone: '13800138000',
      },
    })

    const response = await getCounselorDetail(buildRequest('http://localhost/api/counselors/c-100', 'GET'), {
      params: { id: 'c-100' },
    })
    const payload = (await response.json()) as { success: boolean; data: { id: string } }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('c-100')
  })

  it('更新咨询师信息（本人咨询师可更新）', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'user-counselor-1',
      role: mocked.Role.COUNSELOR,
      name: '王老师',
    })
    mocked.prismaMock.counselor.findUnique.mockResolvedValue({
      id: 'c-100',
      userId: 'user-counselor-1',
    })
    mocked.prismaMock.counselor.update.mockResolvedValue({
      ...createTestCounselor({ id: 'c-100', title: '更新后职称' }),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-03T00:00:00.000Z'),
      user: {
        id: 'user-counselor-1',
        name: '王老师',
        avatar: null,
        email: 'wang@example.com',
        phone: '13800138000',
      },
    })

    const response = await updateCounselor(
      buildRequest('http://localhost/api/counselors/c-100', 'PUT', {
        title: '  更新后职称  ',
      }),
      { params: { id: 'c-100' } },
    )
    const payload = (await response.json()) as {
      success: boolean
      data: { id: string; title: string }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('c-100')
    expect(payload.data.title).toBe('更新后职称')
  })
})
