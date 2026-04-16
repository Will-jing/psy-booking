import { Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

async function getIdFromContext(context: RouteContext): Promise<string> {
  const params = await context.params
  return params.id
}

function canReadAppointment(
  role: Role,
  authUserId: string,
  visitorId: string,
  counselorUserId: string,
): boolean {
  if (role === Role.ADMIN) {
    return true
  }

  if (role === Role.VISITOR && authUserId === visitorId) {
    return true
  }

  if (role === Role.COUNSELOR && authUserId === counselorUserId) {
    return true
  }

  return false
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Appointment detail auth failed:', authError)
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
            phone: true,
            avatar: true,
          },
        },
        counselor: {
          select: {
            id: true,
            title: true,
            specialty: true,
            user: {
              select: {
                id: true,
                name: true,
                avatar: true,
              },
            },
          },
        },
        schedule: {
          select: {
            id: true,
            counselorId: true,
            date: true,
            startTime: true,
            endTime: true,
            status: true,
          },
        },
        room: {
          select: {
            id: true,
            name: true,
            location: true,
            capacity: true,
            status: true,
          },
        },
        bill: {
          select: {
            id: true,
            amount: true,
            status: true,
            paymentMethod: true,
            paidAt: true,
            notes: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    })

    if (!appointment) {
      return error('预约不存在', 'APPOINTMENT_NOT_FOUND', 404)
    }

    if (
      !canReadAppointment(
        authUser.role,
        authUser.userId,
        appointment.visitorId,
        appointment.counselor.user.id,
      )
    ) {
      return error('没有权限查看该预约', 'FORBIDDEN', 403)
    }

    return success(appointment)
  } catch (err) {
    console.error('Appointment detail route failed:', err)
    return error('获取预约详情失败，请稍后重试', 'GET_APPOINTMENT_DETAIL_FAILED', 500)
  }
}
