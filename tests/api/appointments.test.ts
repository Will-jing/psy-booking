import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestAppointment, createTestCounselor, createTestSchedule } from '../helpers/setup'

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
    AppointmentStatus: {
      PENDING: 'PENDING',
      CONFIRMED: 'CONFIRMED',
      IN_PROGRESS: 'IN_PROGRESS',
      COMPLETED: 'COMPLETED',
      CANCELLED: 'CANCELLED',
    },
    BillStatus: {
      UNPAID: 'UNPAID',
      PAID: 'PAID',
      REFUNDED: 'REFUNDED',
    },
    ScheduleStatus: {
      AVAILABLE: 'AVAILABLE',
      BOOKED: 'BOOKED',
    },
    RoomStatus: {
      ACTIVE: 'ACTIVE',
      INACTIVE: 'INACTIVE',
    },
    Role: {
      VISITOR: 'VISITOR',
      COUNSELOR: 'COUNSELOR',
      ADMIN: 'ADMIN',
    },
    AuthError,
    prismaMock: {
      $transaction: vi.fn(),
      schedule: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      counselor: {
        findUnique: vi.fn(),
      },
      appointment: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      bill: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      room: {
        findUnique: vi.fn(),
      },
    },
    requireAuthMock: vi.fn(),
  }
})

vi.mock('@prisma/client', () => ({
  AppointmentStatus: mocked.AppointmentStatus,
  BillStatus: mocked.BillStatus,
  ScheduleStatus: mocked.ScheduleStatus,
  RoomStatus: mocked.RoomStatus,
  Role: mocked.Role,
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
}))

import { POST as createAppointment } from '@/app/api/appointments/route'
import { PUT as confirmAppointment } from '@/app/api/appointments/[id]/confirm/route'
import { PUT as completeAppointment } from '@/app/api/appointments/[id]/complete/route'
import { PUT as cancelAppointment } from '@/app/api/appointments/[id]/cancel/route'

function buildRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe('Appointments API integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocked.prismaMock.$transaction.mockImplementation(async (input: unknown) => {
      if (typeof input === 'function') {
        return input({
          schedule: mocked.prismaMock.schedule,
          counselor: mocked.prismaMock.counselor,
          appointment: mocked.prismaMock.appointment,
          bill: mocked.prismaMock.bill,
          room: mocked.prismaMock.room,
        })
      }

      return [0, []]
    })
  })

  it('完整预约流程：创建 → 确认 → 完成', async () => {
    mocked.requireAuthMock.mockResolvedValueOnce({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '来访者',
    })
    mocked.prismaMock.schedule.findUnique.mockResolvedValue(
      createTestSchedule({
        id: 'schedule-1',
        counselorId: 'counselor-1',
        status: mocked.ScheduleStatus.AVAILABLE,
      }),
    )
    mocked.prismaMock.schedule.updateMany.mockResolvedValue({ count: 1 })
    mocked.prismaMock.counselor.findUnique.mockResolvedValue(
      createTestCounselor({
        id: 'counselor-1',
        pricePerSession: 30000,
      }),
    )
    mocked.prismaMock.appointment.create.mockResolvedValue({
      ...createTestAppointment({
        id: 'appt-1',
        visitorId: 'visitor-1',
        counselorId: 'counselor-1',
        scheduleId: 'schedule-1',
        status: mocked.AppointmentStatus.PENDING,
      }),
      notes: '测试预约',
      createdAt: new Date('2026-01-10T00:00:00.000Z'),
      updatedAt: new Date('2026-01-10T00:00:00.000Z'),
      visitor: {
        id: 'visitor-1',
        name: '来访者',
      },
      counselor: {
        id: 'counselor-1',
        user: {
          id: 'counselor-user-1',
          name: '咨询师',
        },
      },
      room: null,
      schedule: {
        id: 'schedule-1',
        date: new Date('2026-01-10T00:00:00.000Z'),
        startTime: new Date('1970-01-01T09:00:00.000Z'),
        endTime: new Date('1970-01-01T10:00:00.000Z'),
        status: mocked.ScheduleStatus.BOOKED,
      },
    })
    mocked.prismaMock.bill.create.mockResolvedValue({ id: 'bill-1' })

    const createResponse = await createAppointment(
      buildRequest('http://localhost/api/appointments', 'POST', {
        counselorId: 'counselor-1',
        scheduleId: 'schedule-1',
        notes: '测试预约',
      }),
    )
    const createPayload = (await createResponse.json()) as {
      success: boolean
      data: { id: string; status: string }
    }

    expect(createResponse.status).toBe(200)
    expect(createPayload.success).toBe(true)
    expect(createPayload.data.id).toBe('appt-1')
    expect(createPayload.data.status).toBe(mocked.AppointmentStatus.PENDING)
    expect(mocked.prismaMock.bill.create).toHaveBeenCalled()

    mocked.requireAuthMock.mockResolvedValueOnce({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.appointment.findUnique
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.PENDING,
        roomId: null,
        appointmentTime: new Date('2026-01-10T09:00:00.000Z'),
        counselor: {
          userId: 'counselor-user-1',
        },
      })
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.PENDING,
        roomId: null,
        appointmentTime: new Date('2026-01-10T09:00:00.000Z'),
        duration: 60,
      })
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.CONFIRMED,
        roomId: 'room-1',
        appointmentTime: new Date('2026-01-10T09:00:00.000Z'),
        updatedAt: new Date('2026-01-10T09:01:00.000Z'),
      })
    mocked.prismaMock.room.findUnique.mockResolvedValue({
      id: 'room-1',
      status: mocked.RoomStatus.ACTIVE,
    })
    mocked.prismaMock.appointment.findMany.mockResolvedValue([])
    mocked.prismaMock.appointment.updateMany.mockResolvedValueOnce({ count: 1 })

    const confirmResponse = await confirmAppointment(
      buildRequest('http://localhost/api/appointments/appt-1/confirm', 'PUT', { roomId: 'room-1' }),
      { params: { id: 'appt-1' } },
    )
    const confirmPayload = (await confirmResponse.json()) as {
      success: boolean
      data: { id: string; status: string }
    }

    expect(confirmResponse.status).toBe(200)
    expect(confirmPayload.success).toBe(true)
    expect(confirmPayload.data.id).toBe('appt-1')
    expect(confirmPayload.data.status).toBe(mocked.AppointmentStatus.CONFIRMED)

    mocked.requireAuthMock.mockResolvedValueOnce({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.appointment.findUnique
      .mockResolvedValueOnce({
        id: 'appt-1',
        counselor: {
          userId: 'counselor-user-1',
        },
      })
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.COMPLETED,
        updatedAt: new Date('2026-01-10T10:00:00.000Z'),
      })
    mocked.prismaMock.appointment.updateMany.mockResolvedValueOnce({ count: 1 })

    const completeResponse = await completeAppointment(
      buildRequest('http://localhost/api/appointments/appt-1/complete', 'PUT'),
      { params: { id: 'appt-1' } },
    )
    const completePayload = (await completeResponse.json()) as {
      success: boolean
      data: { id: string; status: string }
    }

    expect(completeResponse.status).toBe(200)
    expect(completePayload.success).toBe(true)
    expect(completePayload.data.id).toBe('appt-1')
    expect(completePayload.data.status).toBe(mocked.AppointmentStatus.COMPLETED)
  })

  it('预约冲突检测（同一 schedule 不可重复预约）', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '来访者',
    })
    mocked.prismaMock.schedule.findUnique.mockResolvedValue(
      createTestSchedule({
        id: 'schedule-locked',
        counselorId: 'counselor-1',
        status: mocked.ScheduleStatus.BOOKED,
      }),
    )

    const response = await createAppointment(
      buildRequest('http://localhost/api/appointments', 'POST', {
        counselorId: 'counselor-1',
        scheduleId: 'schedule-locked',
      }),
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(409)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('SCHEDULE_CONFLICT')
    expect(mocked.prismaMock.appointment.create).not.toHaveBeenCalled()
  })

  it('取消预约 + 释放排班', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '来访者',
    })
    mocked.prismaMock.appointment.findUnique
      .mockResolvedValueOnce({
        id: 'appt-2',
        visitorId: 'visitor-1',
      })
      .mockResolvedValueOnce({
        id: 'appt-2',
        scheduleId: 'schedule-2',
        status: mocked.AppointmentStatus.CANCELLED,
        cancelReason: '临时有事',
        updatedAt: new Date('2026-01-11T11:00:00.000Z'),
      })
    mocked.prismaMock.appointment.updateMany.mockResolvedValue({ count: 1 })
    mocked.prismaMock.schedule.updateMany.mockResolvedValue({ count: 1 })
    mocked.prismaMock.bill.findUnique.mockResolvedValue({
      id: 'bill-2',
      status: mocked.BillStatus.UNPAID,
    })

    const response = await cancelAppointment(
      buildRequest('http://localhost/api/appointments/appt-2/cancel', 'PUT', {
        cancelReason: '临时有事',
      }),
      { params: { id: 'appt-2' } },
    )
    const payload = (await response.json()) as {
      success: boolean
      data: { id: string; status: string; cancelReason: string }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('appt-2')
    expect(payload.data.status).toBe(mocked.AppointmentStatus.CANCELLED)
    expect(mocked.prismaMock.schedule.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'schedule-2',
        status: mocked.ScheduleStatus.BOOKED,
      },
      data: {
        status: mocked.ScheduleStatus.AVAILABLE,
      },
    })
  })

  it('状态流转限制（不能从 completed 取消）', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.appointment.findUnique.mockResolvedValue({
      id: 'appt-3',
      visitorId: 'visitor-1',
    })
    mocked.prismaMock.appointment.updateMany.mockResolvedValue({ count: 0 })

    const response = await cancelAppointment(
      buildRequest('http://localhost/api/appointments/appt-3/cancel', 'PUT', {
        cancelReason: '流程结束',
      }),
      { params: { id: 'appt-3' } },
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(400)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('INVALID_STATUS_TRANSITION')
  })

  it('权限检查（visitor 不能确认预约）', async () => {
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'visitor-1',
      role: mocked.Role.VISITOR,
      name: '来访者',
    })
    mocked.prismaMock.appointment.findUnique.mockResolvedValue({
      id: 'appt-4',
      status: mocked.AppointmentStatus.PENDING,
      roomId: null,
      appointmentTime: new Date('2026-01-10T09:00:00.000Z'),
      counselor: {
        userId: 'counselor-user-1',
      },
    })

    const response = await confirmAppointment(
      buildRequest('http://localhost/api/appointments/appt-4/confirm', 'PUT'),
      { params: { id: 'appt-4' } },
    )
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(403)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('FORBIDDEN')
    expect(mocked.prismaMock.appointment.updateMany).not.toHaveBeenCalled()
  })
})
