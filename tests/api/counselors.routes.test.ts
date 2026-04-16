import { beforeEach, describe, expect, it, vi } from 'vitest'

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
    CounselorStatus: {
      ACTIVE: 'ACTIVE',
      INACTIVE: 'INACTIVE',
    },
    AppointmentStatus: {
      PENDING: 'PENDING',
      CONFIRMED: 'CONFIRMED',
      IN_PROGRESS: 'IN_PROGRESS',
    },
    AuthError,
    PrismaClientKnownRequestError,
    prismaMock: {
      $transaction: vi.fn(),
      counselor: {
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      appointment: {
        count: vi.fn(),
      },
    },
    requireAuthMock: vi.fn(),
    hashPasswordMock: vi.fn(),
  }
})

vi.mock('@prisma/client', () => ({
  Role: mocked.Role,
  CounselorStatus: mocked.CounselorStatus,
  AppointmentStatus: mocked.AppointmentStatus,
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
  hashPassword: mocked.hashPasswordMock,
}))

import { GET as listCounselors, POST as createCounselor } from '@/app/api/counselors/route'
import {
  DELETE as deleteCounselor,
  GET as getCounselorDetail,
  PUT as updateCounselor,
} from '@/app/api/counselors/[id]/route'

function buildRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

describe('Counselor routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('GET /api/counselors 返回列表和分页信息', async () => {
    mocked.prismaMock.$transaction.mockResolvedValue([
      2,
      [
        {
          id: 'c1',
          userId: 'u1',
          title: '国家二级心理咨询师',
          specialty: '焦虑',
          bio: '经验丰富',
          pricePerSession: 30000,
          status: mocked.CounselorStatus.ACTIVE,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
          user: {
            id: 'u1',
            name: '张老师',
            avatar: 'avatar.png',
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
      total: 2,
      totalPages: 1,
    })

    const whereArg = mocked.prismaMock.counselor.count.mock.calls[0][0].where as {
      status: string
      OR: Array<Record<string, unknown>>
    }
    expect(whereArg.status).toBe(mocked.CounselorStatus.ACTIVE)
    expect(whereArg.OR).toHaveLength(2)
  })

  it('POST /api/counselors 管理员可创建咨询师', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-id',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.hashPasswordMock.mockResolvedValue('hashed-password')

    const txUserCreate = vi.fn().mockResolvedValue({ id: 'u1' })
    const txCounselorCreate = vi.fn().mockResolvedValue({
      id: 'c1',
      userId: 'u1',
      title: '国家二级心理咨询师',
      specialty: '情绪管理',
      bio: '8年经验',
      pricePerSession: 28000,
      status: mocked.CounselorStatus.ACTIVE,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      user: {
        id: 'u1',
        name: '李老师',
        avatar: null,
        email: 'li@example.com',
        phone: '13800138000',
      },
    })

    mocked.prismaMock.$transaction.mockImplementation(async (input: unknown) => {
      if (typeof input === 'function') {
        return input({
          user: {
            create: txUserCreate,
          },
          counselor: {
            create: txCounselorCreate,
          },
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
        bio: '8年经验',
        pricePerSession: 28000,
      }),
    )
    const payload = (await response.json()) as { success: boolean; data: { id: string } }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('c1')
    expect(mocked.hashPasswordMock).toHaveBeenCalledWith('12345678')
    expect(txUserCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          role: mocked.Role.COUNSELOR,
        }),
      }),
    )
  })

  it('GET /api/counselors/[id] 返回咨询师详情', async () => {
    mocked.prismaMock.counselor.findUnique.mockResolvedValue({
      id: 'c1',
      userId: 'u1',
      title: '国家二级心理咨询师',
      specialty: '婚姻家庭',
      bio: '个人简介',
      pricePerSession: 32000,
      status: mocked.CounselorStatus.ACTIVE,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      user: {
        id: 'u1',
        name: '王老师',
        avatar: null,
        email: 'wang@example.com',
        phone: '13800138001',
      },
    })

    const response = await getCounselorDetail(buildRequest('http://localhost/api/counselors/c1', 'GET'), {
      params: { id: 'c1' },
    })
    const payload = (await response.json()) as { success: boolean; data: { id: string } }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('c1')
  })

  it('PUT /api/counselors/[id] 本人咨询师可更新档案', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'u1',
      role: mocked.Role.COUNSELOR,
      name: '咨询师本人',
    })
    mocked.prismaMock.counselor.findUnique.mockResolvedValue({
      id: 'c1',
      userId: 'u1',
    })
    mocked.prismaMock.counselor.update.mockResolvedValue({
      id: 'c1',
      userId: 'u1',
      title: '更新后职称',
      specialty: '情绪管理',
      bio: '更新简介',
      pricePerSession: 30000,
      status: mocked.CounselorStatus.ACTIVE,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      user: {
        id: 'u1',
        name: '李老师',
        avatar: null,
        email: 'li@example.com',
        phone: null,
      },
    })

    const response = await updateCounselor(
      buildRequest('http://localhost/api/counselors/c1', 'PUT', {
        title: '  更新后职称  ',
      }),
      {
        params: { id: 'c1' },
      },
    )

    expect(response.status).toBe(200)
    expect(mocked.prismaMock.counselor.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: '更新后职称',
        }),
      }),
    )
  })

  it('DELETE /api/counselors/[id] 有未完成预约时拒绝删除', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-id',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.counselor.findUnique.mockResolvedValue({ id: 'c1' })
    mocked.prismaMock.appointment.count.mockResolvedValue(1)

    const response = await deleteCounselor(
      buildRequest('http://localhost/api/counselors/c1', 'DELETE'),
      {
        params: { id: 'c1' },
      },
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(400)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('COUNSELOR_HAS_UNFINISHED_APPOINTMENTS')
    expect(mocked.prismaMock.appointment.count).toHaveBeenCalledWith({
      where: {
        counselorId: 'c1',
        status: {
          in: [
            mocked.AppointmentStatus.PENDING,
            mocked.AppointmentStatus.CONFIRMED,
            mocked.AppointmentStatus.IN_PROGRESS,
          ],
        },
      },
    })
  })

  it('DELETE /api/counselors/[id] 无未完成预约时软删除为 INACTIVE', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-id',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.counselor.findUnique.mockResolvedValue({ id: 'c1' })
    mocked.prismaMock.appointment.count.mockResolvedValue(0)
    mocked.prismaMock.counselor.update.mockResolvedValue({
      id: 'c1',
      status: mocked.CounselorStatus.INACTIVE,
    })

    const response = await deleteCounselor(
      buildRequest('http://localhost/api/counselors/c1', 'DELETE'),
      {
        params: { id: 'c1' },
      },
    )
    const payload = (await response.json()) as {
      success: boolean
      data: { id: string; status: string }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.status).toBe(mocked.CounselorStatus.INACTIVE)
  })
})
