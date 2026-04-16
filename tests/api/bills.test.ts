import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestBill } from '../helpers/setup'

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
        findUnique: vi.fn(),
        updateMany: vi.fn(),
        aggregate: vi.fn(),
        count: vi.fn(),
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

import { PUT as payBill } from '@/app/api/bills/[id]/pay/route'
import { GET as getBillStats } from '@/app/api/bills/stats/route'

function buildRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe('Bills API integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocked.prismaMock.$transaction.mockImplementation(async (input: unknown) => {
      if (typeof input === 'function') {
        return input({
          bill: mocked.prismaMock.bill,
        })
      }

      return [0, []]
    })
  })

  it('标记付款成功', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.bill.findUnique
      .mockResolvedValueOnce({
        id: 'bill-1',
      })
      .mockResolvedValueOnce({
        ...createTestBill({
          id: 'bill-1',
          status: mocked.BillStatus.PAID,
          paymentMethod: mocked.PaymentMethod.CASH,
        }),
        paidAt: new Date('2026-01-12T00:00:00.000Z'),
        notes: '现场支付',
        createdAt: new Date('2026-01-10T00:00:00.000Z'),
        updatedAt: new Date('2026-01-12T00:00:00.000Z'),
      })
    mocked.prismaMock.bill.updateMany.mockResolvedValue({ count: 1 })

    const response = await payBill(
      buildRequest('http://localhost/api/bills/bill-1/pay', 'PUT', {
        paymentMethod: mocked.PaymentMethod.CASH,
        notes: '  现场支付  ',
      }),
      { params: { id: 'bill-1' } },
    )
    const payload = (await response.json()) as {
      success: boolean
      data: { id: string; status: string; paymentMethod: string; notes: string }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('bill-1')
    expect(payload.data.status).toBe(mocked.BillStatus.PAID)
    expect(payload.data.paymentMethod).toBe(mocked.PaymentMethod.CASH)
    expect(payload.data.notes).toBe('现场支付')
  })

  it('重复付款防护', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.bill.findUnique.mockResolvedValue({
      id: 'bill-1',
    })
    mocked.prismaMock.bill.updateMany.mockResolvedValue({ count: 0 })

    const response = await payBill(
      buildRequest('http://localhost/api/bills/bill-1/pay', 'PUT', {
        paymentMethod: mocked.PaymentMethod.TRANSFER,
      }),
      { params: { id: 'bill-1' } },
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(409)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('BILL_STATUS_CONFLICT')
  })

  it('非管理员不能标记付款', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '来访者',
    })

    const response = await payBill(
      buildRequest('http://localhost/api/bills/bill-1/pay', 'PUT', {
        paymentMethod: mocked.PaymentMethod.CASH,
      }),
      { params: { id: 'bill-1' } },
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(403)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('FORBIDDEN')
  })

  it('统计接口返回汇总数据', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.$transaction.mockResolvedValue([
      { _sum: { amount: 56000 } },
      { _sum: { amount: 9000 } },
      4,
      3,
      [
        {
          appointmentId: 'appt-1',
          _sum: { amount: 30000 },
          _count: { _all: 2 },
        },
        {
          appointmentId: 'appt-2',
          _sum: { amount: 26000 },
          _count: { _all: 1 },
        },
      ],
    ])
    mocked.prismaMock.appointment.findMany.mockResolvedValue([
      {
        id: 'appt-1',
        counselorId: 'c1',
        counselor: { user: { name: '张老师' } },
      },
      {
        id: 'appt-2',
        counselorId: 'c1',
        counselor: { user: { name: '张老师' } },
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
    expect(payload.data.totalRevenue).toBe(56000)
    expect(payload.data.totalUnpaid).toBe(9000)
    expect(payload.data.appointmentCount).toBe(4)
    expect(payload.data.paidCount).toBe(3)
    expect(payload.data.counselorStats).toEqual([
      {
        counselorId: 'c1',
        counselorName: '张老师',
        revenue: 56000,
        count: 3,
      },
    ])
  })

  it('统计接口权限检查', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'counselor-1',
      role: mocked.Role.COUNSELOR,
      name: '咨询师',
    })

    const response = await getBillStats(buildRequest('http://localhost/api/bills/stats', 'GET'))
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(403)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('FORBIDDEN')
  })
})
