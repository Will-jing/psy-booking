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
    AppointmentStatus: {
      PENDING: 'PENDING',
      CONFIRMED: 'CONFIRMED',
      IN_PROGRESS: 'IN_PROGRESS',
      COMPLETED: 'COMPLETED',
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
      appointment: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        updateMany: vi.fn(),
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
  RoomStatus: mocked.RoomStatus,
  Role: mocked.Role,
}))

vi.mock('@/lib/prisma', () => ({
  prisma: mocked.prismaMock,
}))

vi.mock('@/lib/auth', () => ({
  AuthError: mocked.AuthError,
  requireAuth: mocked.requireAuthMock,
}))

import { PUT as confirmAppointment } from '@/app/api/appointments/[id]/confirm/route'

function buildRequest(body?: unknown): Request {
  return new Request('http://localhost/api/appointments/appt-1/confirm', {
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

describe('Appointment confirm route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocked.prismaMock.$transaction.mockImplementation(async (input: unknown) => {
      if (typeof input === 'function') {
        return input({
          appointment: mocked.prismaMock.appointment,
          room: mocked.prismaMock.room,
        })
      }

      return null
    })
    mocked.requireAuthMock.mockResolvedValue({
      userId: 'admin-1',
      role: mocked.Role.ADMIN,
      name: '管理员',
    })
    mocked.prismaMock.room.findUnique.mockResolvedValue({
      id: 'room-1',
      status: mocked.RoomStatus.ACTIVE,
    })
  })

  it('时间段重叠时返回咨询室冲突', async () => {
    const baseTime = new Date('2026-01-01T10:00:00.000Z')

    mocked.prismaMock.appointment.findUnique
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.PENDING,
        roomId: 'room-1',
        appointmentTime: baseTime,
        counselor: {
          userId: 'counselor-1',
        },
      })
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.PENDING,
        roomId: 'room-1',
        appointmentTime: baseTime,
        duration: 50,
      })

    mocked.prismaMock.appointment.findMany.mockResolvedValue([
      {
        id: 'appt-2',
        appointmentTime: new Date('2026-01-01T10:30:00.000Z'),
        duration: 50,
      },
    ])

    const response = await confirmAppointment(buildRequest(), {
      params: { id: 'appt-1' },
    })
    const payload = (await response.json()) as { success: boolean; code: string }

    expect(response.status).toBe(409)
    expect(payload.success).toBe(false)
    expect(payload.code).toBe('ROOM_TIME_CONFLICT')
    expect(mocked.prismaMock.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          appointmentTime: {
            lt: new Date('2026-01-01T10:50:00.000Z'),
          },
        }),
      }),
    )
  })

  it('无重叠时可确认预约', async () => {
    const baseTime = new Date('2026-01-01T10:00:00.000Z')
    const updatedAt = new Date('2026-01-01T10:10:00.000Z')

    mocked.prismaMock.appointment.findUnique
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.PENDING,
        roomId: 'room-1',
        appointmentTime: baseTime,
        counselor: {
          userId: 'counselor-1',
        },
      })
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.PENDING,
        roomId: 'room-1',
        appointmentTime: baseTime,
        duration: 50,
      })
      .mockResolvedValueOnce({
        id: 'appt-1',
        status: mocked.AppointmentStatus.CONFIRMED,
        roomId: 'room-1',
        appointmentTime: baseTime,
        updatedAt,
      })

    mocked.prismaMock.appointment.findMany.mockResolvedValue([
      {
        id: 'appt-2',
        appointmentTime: new Date('2026-01-01T08:00:00.000Z'),
        duration: 30,
      },
    ])
    mocked.prismaMock.appointment.updateMany.mockResolvedValue({
      count: 1,
    })

    const response = await confirmAppointment(buildRequest(), {
      params: { id: 'appt-1' },
    })
    const payload = (await response.json()) as {
      success: boolean
      data: { id: string; status: string }
    }

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.data.id).toBe('appt-1')
    expect(payload.data.status).toBe(mocked.AppointmentStatus.CONFIRMED)
  })
})
