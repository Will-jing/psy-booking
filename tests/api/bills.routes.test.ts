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

  return {
    Role: {
      VISITOR: 'VISITOR',
      COUNSELOR: 'COUNSELOR',
      ADMIN: 'ADMIN',
    },
    BillStatus: {
      UNPAID: 'UNPAID',
      PAID: 'PAID',
      REFUNDED: 'REFUNDED',
    },
    PaymentMethod: {
      CASH: 'CASH',
      TRANSFER: 'TRANSFER',
      OTHER: 'OTHER',
    },
    AuthError,
    prismaMock: {
      $transaction: vi.fn(),
      bill: {
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
        aggregate: vi.fn(),
        groupBy: vi.fn(),
      },
      appointment: {
        findMany: vi.fn(),
      },
    },
    requireAuthMock: vi.fn(),
  }
})

vi.mock('@prisma/client', () => ({
  Role: mocked.Role,
  BillStatus: mocked.BillStatus,
  PaymentMethod: mocked.PaymentMethod,
}))

vi.mock('@/lib/prisma', () => ({
  prisma: mocked.prismaMock,
}))

vi.mock('@/lib/auth', () => ({
  AuthError: mocked.AuthError,
  requireAuth: mocked.requireAuthMock,
}))

import { GET as listBills } from '@/app/api/bills/route'
import { GET as getBillDetail } from '@/app/api/bills/[id]/route'
import { PUT as payBill } from '@/app/api/bills/[id]/pay/route'
import { GET as getBillStats } from '@/app/api/bills/stats/route'

function buildRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

describe('Bill routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('GET /api/bills 咨询师可查看自己相关账单', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'counselor-user-1',
      role: mocked.Role.COUNSELOR,
      name: '咨询师',
    })
    mocked.prismaMock.$transaction.mockResolvedValue([1, [{ id: 'b1' }]])

    const response = await listBills(
      buildRequest('http://localhost/api/bills?page=1&pageSize=10&status=paid', 'GET'),
    )
    const payload = (await response.json()) as {
      success: boolean
      data: Array<{ id: string }>
      pagination: { total: number }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data).toHaveLength(1)
    expect(payload.pagination.total).toBe(1)
    expect(mocked.prismaMock.bill.count).toHaveBeenCalled()

    const whereArg = mocked.prismaMock.bill.count.mock.calls[0][0].where as {
      status: string
      appointment: { is: { counselor: { is: { userId: string } } } }
    }
    expect(whereArg.status).toBe(mocked.BillStatus.PAID)
    expect(whereArg.appointment.is.counselor.is.userId).toBe('counselor-user-1')
  })

  it('GET /api/bills/[id] 仅相关人可查看账单详情', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '来访者',
    })
    mocked.prismaMock.bill.findUnique.mockResolvedValue({
      id: 'b1',
      appointment: {
        visitorId: 'visitor-1',
        counselor: {
          user: { id: 'counselor-user-1' },
        },
      },
    })

    const response = await getBillDetail(buildRequest('http://localhost/api/bills/b1', 'GET'), {
      params: { id: 'b1' },
    })
    const payload = (await response.json()) as { success: boolean; data: { id: string } }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('b1')
  })

  it('PUT /api/bills/[id]/pay 仅允许 UNPAID -> PAID', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.$transaction.mockImplementation(async (input: unknown) => {
      if (typeof input === 'function') {
        return input({
          bill: mocked.prismaMock.bill,
        })
      }

      return [0, []]
    })
    mocked.prismaMock.bill.findUnique
      .mockResolvedValueOnce({
        id: 'b1',
      })
      .mockResolvedValueOnce({
        id: 'b1',
        appointmentId: 'a1',
        amount: 10000,
        status: mocked.BillStatus.PAID,
        paymentMethod: mocked.PaymentMethod.CASH,
        paidAt: new Date('2026-01-01T00:00:00.000Z'),
        notes: '已现场支付',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      })
    mocked.prismaMock.bill.updateMany.mockResolvedValue({
      count: 1,
    })

    const response = await payBill(
      buildRequest('http://localhost/api/bills/b1/pay', 'PUT', {
        paymentMethod: mocked.PaymentMethod.CASH,
        notes: '  已现场支付  ',
      }),
      {
        params: { id: 'b1' },
      },
    )
    const payload = (await response.json()) as {
      success: boolean
      data: { status: string; paymentMethod: string; notes: string }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.status).toBe(mocked.BillStatus.PAID)
    expect(payload.data.paymentMethod).toBe(mocked.PaymentMethod.CASH)
    expect(payload.data.notes).toBe('已现场支付')
    expect(mocked.prismaMock.bill.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'b1',
        status: mocked.BillStatus.UNPAID,
      },
      data: expect.objectContaining({
        status: mocked.BillStatus.PAID,
        paidAt: expect.any(Date),
      }),
    })
  })

  it('PUT /api/bills/[id]/pay 状态并发变更时返回 409', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.$transaction.mockImplementation(async (input: unknown) => {
      if (typeof input === 'function') {
        return input({
          bill: mocked.prismaMock.bill,
        })
      }

      return [0, []]
    })
    mocked.prismaMock.bill.findUnique.mockResolvedValue({
      id: 'b1',
    })
    mocked.prismaMock.bill.updateMany.mockResolvedValue({
      count: 0,
    })

    const response = await payBill(
      buildRequest('http://localhost/api/bills/b1/pay', 'PUT', {
        paymentMethod: mocked.PaymentMethod.CASH,
        notes: '  已现场支付  ',
      }),
      {
        params: { id: 'b1' },
      },
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(409)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('BILL_STATUS_CONFLICT')
  })

  it('GET /api/bills/stats 返回统计与咨询师排行', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.$transaction.mockResolvedValue([
      { _sum: { amount: 35000 } },
      { _sum: { amount: 12000 } },
      5,
      2,
      [
        {
          appointmentId: 'a1',
          _sum: { amount: 20000 },
          _count: { _all: 1 },
        },
        {
          appointmentId: 'a2',
          _sum: { amount: 15000 },
          _count: { _all: 1 },
        },
      ],
    ])
    mocked.prismaMock.appointment.findMany.mockResolvedValue([
      {
        id: 'a1',
        counselorId: 'c1',
        counselor: {
          user: {
            name: '王老师',
          },
        },
      },
      {
        id: 'a2',
        counselorId: 'c1',
        counselor: {
          user: {
            name: '王老师',
          },
        },
      },
    ])

    const response = await getBillStats(
      buildRequest('http://localhost/api/bills/stats?startDate=2026-01-01&endDate=2026-01-31', 'GET'),
    )
    const payload = (await response.json()) as {
      success: boolean
      data: {
        totalRevenue: number
        totalUnpaid: number
        appointmentCount: number
        paidCount: number
        counselorStats: Array<{ counselorId: string; revenue: number; count: number }>
      }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.totalRevenue).toBe(35000)
    expect(payload.data.totalUnpaid).toBe(12000)
    expect(payload.data.appointmentCount).toBe(5)
    expect(payload.data.paidCount).toBe(2)
    expect(payload.data.counselorStats).toEqual([
      {
        counselorId: 'c1',
        counselorName: '王老师',
        revenue: 35000,
        count: 2,
      },
    ])
  })
})
