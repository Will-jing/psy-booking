import { AppointmentStatus, BillStatus, Role, ScheduleStatus } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface CancelBody {
  cancelReason: string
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

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Appointment cancel auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少预约 id', 'INVALID_PARAMS', 400)
    }

    let body
    try {
      body = (await request.json()) as Partial<CancelBody>
    } catch (parseErr) {
      console.error('Appointment cancel body parse failed:', parseErr)
      return error('请求体必须为 JSON 对象', 'INVALID_PARAMS', 400)
    }

    const cancelReason = body.cancelReason?.trim()
    if (!cancelReason) {
      return error('cancelReason 为必填字段', 'INVALID_PARAMS', 400)
    }

    const existing = await prisma.appointment.findUnique({
      where: { id },
      select: {
        id: true,
        visitorId: true,
      },
    })

    if (!existing) {
      return error('预约不存在', 'APPOINTMENT_NOT_FOUND', 404)
    }

    const canCancelByRole =
      authUser.role === Role.ADMIN ||
      authUser.role === Role.COUNSELOR ||
      (authUser.role === Role.VISITOR && authUser.userId === existing.visitorId)

    if (!canCancelByRole) {
      return error('没有权限取消该预约', 'FORBIDDEN', 403)
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.appointment.updateMany({
        where: {
          id: existing.id,
          status: {
            in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED],
          },
        },
        data: {
          status: AppointmentStatus.CANCELLED,
          cancelReason,
        },
      })

      if (updateResult.count === 0) {
        throw new RouteError('仅 PENDING 或 CONFIRMED 状态可取消', 'INVALID_STATUS_TRANSITION', 400)
      }

      const appointment = await tx.appointment.findUnique({
        where: { id: existing.id },
        select: {
          id: true,
          scheduleId: true,
          status: true,
          cancelReason: true,
          updatedAt: true,
        },
      })

      if (!appointment) {
        throw new RouteError('预约不存在', 'APPOINTMENT_NOT_FOUND', 404)
      }

      await tx.schedule.updateMany({
        where: {
          id: appointment.scheduleId,
          status: ScheduleStatus.BOOKED,
        },
        data: {
          status: ScheduleStatus.AVAILABLE,
        },
      })

      const bill = await tx.bill.findUnique({
        where: { appointmentId: appointment.id },
        select: {
          id: true,
          status: true,
        },
      })

      if (bill?.status === BillStatus.PAID) {
        await tx.bill.update({
          where: { id: bill.id },
          data: {
            status: BillStatus.REFUNDED,
          },
        })
      }

      return appointment
    })

    return success(updated)
  } catch (err) {
    if (err instanceof RouteError) {
      return error(err.message, err.code, err.status)
    }

    console.error('Appointment cancel route failed:', err)
    return error('取消预约失败，请稍后重试', 'CANCEL_APPOINTMENT_FAILED', 500)
  }
}
