import { BillStatus, PaymentMethod, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface PayBillBody {
  paymentMethod: PaymentMethod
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

async function getIdFromContext(context: RouteContext): Promise<string> {
  const params = await context.params
  return params.id
}

function parsePaymentMethod(value: unknown): PaymentMethod | null {
  if (typeof value !== 'string') {
    return null
  }

  if (Object.values(PaymentMethod).includes(value as PaymentMethod)) {
    return value as PaymentMethod
  }

  return null
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Bill pay auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可标记账单已付款', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少账单 id', 'INVALID_PARAMS', 400)
    }

    let body
    try {
      body = (await request.json()) as Partial<PayBillBody>
    } catch (parseErr) {
      console.error('Bill pay body parse failed:', parseErr)
      return error('请求体必须为 JSON 对象', 'INVALID_PARAMS', 400)
    }

    const paymentMethod = parsePaymentMethod(body.paymentMethod)
    if (!paymentMethod) {
      return error('paymentMethod 非法，仅支持 CASH/TRANSFER/OTHER', 'INVALID_PARAMS', 400)
    }

    if (body.notes !== undefined && typeof body.notes !== 'string') {
      return error('notes 必须为字符串', 'INVALID_PARAMS', 400)
    }

    const notes = body.notes?.trim()
    const updated = await prisma.$transaction(async (tx) => {
      const existingBill = await tx.bill.findUnique({
        where: { id },
        select: {
          id: true,
        },
      })

      if (!existingBill) {
        throw new RouteError('账单不存在', 'BILL_NOT_FOUND', 404)
      }

      const updateResult = await tx.bill.updateMany({
        where: {
          id: existingBill.id,
          status: BillStatus.UNPAID,
        },
        data: {
          status: BillStatus.PAID,
          paymentMethod,
          paidAt: new Date(),
          notes: notes || null,
        },
      })

      if (updateResult.count === 0) {
        throw new RouteError('账单状态已变更，请刷新后重试', 'BILL_STATUS_CONFLICT', 409)
      }

      const latestBill = await tx.bill.findUnique({
        where: { id: existingBill.id },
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
        },
      })

      if (!latestBill) {
        throw new RouteError('账单不存在', 'BILL_NOT_FOUND', 404)
      }

      return latestBill
    })

    return success(updated)
  } catch (err) {
    if (err instanceof RouteError) {
      return error(err.message, err.code, err.status)
    }

    console.error('Bill pay route failed:', err)
    return error('标记账单付款失败，请稍后重试', 'PAY_BILL_FAILED', 500)
  }
}
