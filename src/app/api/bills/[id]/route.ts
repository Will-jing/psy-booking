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

function canReadBill(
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
      console.error('Bill detail auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少账单 id', 'INVALID_PARAMS', 400)
    }

    const bill = await prisma.bill.findUnique({
      where: { id },
      select: {
        id: true,
        appointmentId: true,
        amount: true,
        status: true,
        paymentMethod: true,
        paidAt: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
        appointment: {
          select: {
            id: true,
            appointmentTime: true,
            status: true,
            visitorId: true,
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
                user: {
                  select: {
                    id: true,
                    name: true,
                    avatar: true,
                  },
                },
              },
            },
            room: {
              select: {
                id: true,
                name: true,
                location: true,
              },
            },
          },
        },
      },
    })

    if (!bill) {
      return error('账单不存在', 'BILL_NOT_FOUND', 404)
    }

    if (
      !canReadBill(
        authUser.role,
        authUser.userId,
        bill.appointment.visitorId,
        bill.appointment.counselor.user.id,
      )
    ) {
      return error('没有权限查看该账单', 'FORBIDDEN', 403)
    }

    return success(bill)
  } catch (err) {
    console.error('Bill detail route failed:', err)
    return error('获取账单详情失败，请稍后重试', 'GET_BILL_DETAIL_FAILED', 500)
  }
}
