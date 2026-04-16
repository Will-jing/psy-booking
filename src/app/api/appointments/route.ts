import {
  AppointmentStatus,
  BillStatus,
  Prisma,
  Role,
  ScheduleStatus,
} from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

const DEFAULT_PAGE = 1
const DEFAULT_PAGE_SIZE = 10
const MAX_PAGE_SIZE = 100
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

interface CreateAppointmentBody {
  counselorId: string
  scheduleId: string
  notes?: string
}

class RouteError extends Error {
  code: string
  status: number

  constructor(message: string, code: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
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

function parseAppointmentStatus(value: string | null): AppointmentStatus | undefined | null {
  if (!value) {
    return undefined
  }

  if (Object.values(AppointmentStatus).includes(value as AppointmentStatus)) {
    return value as AppointmentStatus
  }

  return null
}

function parseIsoDate(value: string | null): Date | null {
  if (!value || !ISO_DATE_PATTERN.test(value)) {
    return null
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  if (parsed.toISOString().slice(0, 10) !== value) {
    return null
  }

  return parsed
}

function toDayStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

function toDayEnd(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999),
  )
}

function buildAppointmentTime(date: Date, time: Date): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      time.getUTCHours(),
      time.getUTCMinutes(),
      time.getUTCSeconds(),
      0,
    ),
  )
}

function calcDurationInMinutes(startTime: Date, endTime: Date): number {
  const durationMs = endTime.getTime() - startTime.getTime()
  return Math.max(1, Math.floor(durationMs / (60 * 1000)))
}

export async function GET(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Appointments list auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const { searchParams } = new URL(request.url)
    const page = parsePositiveInt(searchParams.get('page'), DEFAULT_PAGE)
    const rawPageSize = parsePositiveInt(searchParams.get('pageSize'), DEFAULT_PAGE_SIZE)
    const pageSize = Math.min(rawPageSize, MAX_PAGE_SIZE)
    const status = parseAppointmentStatus(searchParams.get('status'))
    const startDateRaw = searchParams.get('startDate')
    const endDateRaw = searchParams.get('endDate')
    const startDate = parseIsoDate(startDateRaw)
    const endDate = parseIsoDate(endDateRaw)

    if (status === null) {
      return error('status 参数非法', 'INVALID_PARAMS', 400)
    }

    if (startDateRaw && !startDate) {
      return error('startDate 格式非法，必须为 ISO 日期', 'INVALID_PARAMS', 400)
    }

    if (endDateRaw && !endDate) {
      return error('endDate 格式非法，必须为 ISO 日期', 'INVALID_PARAMS', 400)
    }

    if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
      return error('startDate 不能晚于 endDate', 'INVALID_PARAMS', 400)
    }

    const where: Prisma.AppointmentWhereInput = {}
    if (authUser.role === Role.COUNSELOR) {
      where.counselor = { is: { userId: authUser.userId } }
    } else if (authUser.role === Role.VISITOR) {
      where.visitorId = authUser.userId
    }

    if (status) {
      where.status = status
    }

    if (startDate || endDate) {
      where.appointmentTime = {}
      if (startDate) {
        where.appointmentTime.gte = toDayStart(startDate)
      }
      if (endDate) {
        where.appointmentTime.lte = toDayEnd(endDate)
      }
    }

    const [total, appointments] = await prisma.$transaction([
      prisma.appointment.count({ where }),
      prisma.appointment.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { appointmentTime: 'desc' },
        select: {
          id: true,
          visitorId: true,
          counselorId: true,
          scheduleId: true,
          roomId: true,
          appointmentTime: true,
          duration: true,
          status: true,
          notes: true,
          cancelReason: true,
          createdAt: true,
          updatedAt: true,
          visitor: {
            select: {
              id: true,
              name: true,
            },
          },
          counselor: {
            select: {
              id: true,
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          room: {
            select: {
              id: true,
              name: true,
            },
          },
          schedule: {
            select: {
              id: true,
              date: true,
              startTime: true,
              endTime: true,
              status: true,
            },
          },
        },
      }),
    ])

    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize)
    return success(appointments, {
      page,
      pageSize,
      total,
      totalPages,
    })
  } catch (err) {
    console.error('Appointments list route failed:', err)
    return error('获取预约列表失败，请稍后重试', 'GET_APPOINTMENTS_FAILED', 500)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Appointment create auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.VISITOR) {
      return error('仅来访者可创建预约', 'FORBIDDEN', 403)
    }

    let body
    try {
      body = (await request.json()) as Partial<CreateAppointmentBody>
    } catch (parseErr) {
      console.error('Appointment create body parse failed:', parseErr)
      return error('请求体必须为 JSON 对象', 'INVALID_PARAMS', 400)
    }
    const counselorId = body.counselorId?.trim()
    const scheduleId = body.scheduleId?.trim()
    const notes = typeof body.notes === 'string' ? body.notes.trim() : undefined

    if (!counselorId || !scheduleId) {
      return error('counselorId 和 scheduleId 为必填字段', 'INVALID_PARAMS', 400)
    }

    const created = await prisma.$transaction(async (tx) => {
      const schedule = await tx.schedule.findUnique({
        where: { id: scheduleId },
        select: {
          id: true,
          counselorId: true,
          status: true,
          date: true,
          startTime: true,
          endTime: true,
        },
      })

      if (!schedule) {
        throw new RouteError('排班不存在', 'SCHEDULE_NOT_FOUND', 404)
      }

      if (schedule.counselorId !== counselorId) {
        throw new RouteError('schedule 与 counselorId 不匹配', 'INVALID_PARAMS', 400)
      }

      if (schedule.status !== ScheduleStatus.AVAILABLE) {
        throw new RouteError('该时段已被预约', 'SCHEDULE_CONFLICT', 409)
      }

      const lockResult = await tx.schedule.updateMany({
        where: {
          id: schedule.id,
          status: ScheduleStatus.AVAILABLE,
        },
        data: {
          status: ScheduleStatus.BOOKED,
        },
      })

      if (lockResult.count === 0) {
        throw new RouteError('该时段已被预约', 'SCHEDULE_CONFLICT', 409)
      }

      const counselor = await tx.counselor.findUnique({
        where: { id: counselorId },
        select: {
          id: true,
          pricePerSession: true,
        },
      })

      if (!counselor) {
        throw new RouteError('咨询师不存在', 'COUNSELOR_NOT_FOUND', 404)
      }

      const appointment = await tx.appointment.create({
        data: {
          visitorId: authUser.userId,
          counselorId,
          scheduleId,
          appointmentTime: buildAppointmentTime(schedule.date, schedule.startTime),
          duration: calcDurationInMinutes(schedule.startTime, schedule.endTime),
          status: AppointmentStatus.PENDING,
          notes: notes || null,
        },
        select: {
          id: true,
          visitorId: true,
          counselorId: true,
          scheduleId: true,
          roomId: true,
          appointmentTime: true,
          duration: true,
          status: true,
          notes: true,
          cancelReason: true,
          createdAt: true,
          updatedAt: true,
          visitor: {
            select: {
              id: true,
              name: true,
            },
          },
          counselor: {
            select: {
              id: true,
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          room: {
            select: {
              id: true,
              name: true,
            },
          },
          schedule: {
            select: {
              id: true,
              date: true,
              startTime: true,
              endTime: true,
              status: true,
            },
          },
        },
      })

      await tx.bill.create({
        data: {
          appointmentId: appointment.id,
          amount: counselor.pricePerSession,
          status: BillStatus.UNPAID,
        },
      })

      return appointment
    })

    return success(created)
  } catch (err) {
    if (err instanceof RouteError) {
      return error(err.message, err.code, err.status)
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Appointment create conflict:', err)
      return error('该时段已被预约', 'SCHEDULE_CONFLICT', 409)
    }

    console.error('Appointment create route failed:', err)
    return error('创建预约失败，请稍后重试', 'CREATE_APPOINTMENT_FAILED', 500)
  }
}
