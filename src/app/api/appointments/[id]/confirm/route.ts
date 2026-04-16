import { AppointmentStatus, Role, RoomStatus } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface ConfirmBody {
  roomId?: string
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

async function getIdFromContext(context: RouteContext): Promise<string> {
  const params = await context.params
  return params.id
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000)
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Appointment confirm auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少预约 id', 'INVALID_PARAMS', 400)
    }

    let body: Partial<ConfirmBody> = {}
    try {
      const rawBody = await request.text()
      if (rawBody.trim()) {
        const parsed = JSON.parse(rawBody) as unknown
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return error('请求体必须为 JSON 对象', 'INVALID_PARAMS', 400)
        }
        body = parsed as Partial<ConfirmBody>
      }
    } catch (parseErr) {
      console.error('Appointment confirm body parse failed:', parseErr)
      return error('请求体必须为 JSON 对象', 'INVALID_PARAMS', 400)
    }

    const roomId = typeof body.roomId === 'string' ? body.roomId.trim() : undefined
    if (typeof body.roomId !== 'undefined' && !roomId) {
      return error('roomId 不能为空字符串', 'INVALID_PARAMS', 400)
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        roomId: true,
        appointmentTime: true,
        counselor: {
          select: {
            userId: true,
          },
        },
      },
    })

    if (!appointment) {
      return error('预约不存在', 'APPOINTMENT_NOT_FOUND', 404)
    }

    const isAdmin = authUser.role === Role.ADMIN
    const isOwnerCounselor =
      authUser.role === Role.COUNSELOR && authUser.userId === appointment.counselor.userId

    if (!isAdmin && !isOwnerCounselor) {
      return error('仅管理员或该预约咨询师可确认预约', 'FORBIDDEN', 403)
    }

    const updated = await prisma.$transaction(async (tx) => {
      const latest = await tx.appointment.findUnique({
        where: { id: appointment.id },
        select: {
          id: true,
          status: true,
          roomId: true,
          appointmentTime: true,
          duration: true,
        },
      })

      if (!latest) {
        throw new RouteError('预约不存在', 'APPOINTMENT_NOT_FOUND', 404)
      }

      if (latest.status !== AppointmentStatus.PENDING) {
        throw new RouteError('仅 PENDING 状态可确认', 'INVALID_STATUS_TRANSITION', 400)
      }

      const nextRoomId = roomId ?? latest.roomId ?? undefined
      if (nextRoomId) {
        const room = await tx.room.findUnique({
          where: { id: nextRoomId },
          select: {
            id: true,
            status: true,
          },
        })

        if (!room || room.status !== RoomStatus.ACTIVE) {
          throw new RouteError('咨询室不存在或不可用', 'ROOM_NOT_AVAILABLE', 400)
        }

        const latestStart = latest.appointmentTime
        const latestEnd = addMinutes(latestStart, latest.duration)
        const potentialConflicts = await tx.appointment.findMany({
          where: {
            id: { not: latest.id },
            roomId: nextRoomId,
            appointmentTime: { lt: latestEnd },
            status: {
              in: [
                AppointmentStatus.PENDING,
                AppointmentStatus.CONFIRMED,
                AppointmentStatus.IN_PROGRESS,
              ],
            },
          },
          select: {
            id: true,
            appointmentTime: true,
            duration: true,
          },
        })
        const roomConflict = potentialConflicts.find((existingAppointment) => {
          const existingStart = existingAppointment.appointmentTime
          const existingEnd = addMinutes(existingStart, existingAppointment.duration)
          return existingEnd > latestStart
        })

        if (roomConflict) {
          throw new RouteError('该时段咨询室已被占用', 'ROOM_TIME_CONFLICT', 409)
        }
      }

      const updateResult = await tx.appointment.updateMany({
        where: {
          id: latest.id,
          status: AppointmentStatus.PENDING,
        },
        data: {
          status: AppointmentStatus.CONFIRMED,
          ...(roomId ? { roomId } : {}),
        },
      })

      if (updateResult.count === 0) {
        throw new RouteError('仅 PENDING 状态可确认', 'INVALID_STATUS_TRANSITION', 400)
      }

      const confirmed = await tx.appointment.findUnique({
        where: { id: latest.id },
        select: {
          id: true,
          status: true,
          roomId: true,
          appointmentTime: true,
          updatedAt: true,
        },
      })

      if (!confirmed) {
        throw new RouteError('预约不存在', 'APPOINTMENT_NOT_FOUND', 404)
      }

      return confirmed
    })

    return success(updated)
  } catch (err) {
    if (err instanceof RouteError) {
      return error(err.message, err.code, err.status)
    }

    console.error('Appointment confirm route failed:', err)
    return error('确认预约失败，请稍后重试', 'CONFIRM_APPOINTMENT_FAILED', 500)
  }
}
