import { AppointmentStatus, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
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
      console.error('Appointment complete auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少预约 id', 'INVALID_PARAMS', 400)
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      select: {
        id: true,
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
      return error('仅管理员或该预约咨询师可完成预约', 'FORBIDDEN', 403)
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.appointment.updateMany({
        where: {
          id: appointment.id,
          status: {
            in: [AppointmentStatus.CONFIRMED, AppointmentStatus.IN_PROGRESS],
          },
        },
        data: {
          status: AppointmentStatus.COMPLETED,
        },
      })

      if (updateResult.count === 0) {
        throw new RouteError(
          '仅 CONFIRMED 或 IN_PROGRESS 状态可完成',
          'INVALID_STATUS_TRANSITION',
          400,
        )
      }

      const completed = await tx.appointment.findUnique({
        where: { id: appointment.id },
        select: {
          id: true,
          status: true,
          updatedAt: true,
        },
      })

      if (!completed) {
        throw new RouteError('预约不存在', 'APPOINTMENT_NOT_FOUND', 404)
      }

      return completed
    })

    return success(updated)
  } catch (err) {
    if (err instanceof RouteError) {
      return error(err.message, err.code, err.status)
    }

    console.error('Appointment complete route failed:', err)
    return error('完成预约失败，请稍后重试', 'COMPLETE_APPOINTMENT_FAILED', 500)
  }
}
