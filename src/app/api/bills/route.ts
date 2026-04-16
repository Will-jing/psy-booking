import { BillStatus, Prisma, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

const DEFAULT_PAGE = 1
const DEFAULT_PAGE_SIZE = 10
const MAX_PAGE_SIZE = 100
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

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

function parseBillStatus(value: string | null): BillStatus | undefined | null {
  if (!value) {
    return undefined
  }

  const normalized = value.trim().toLowerCase()
  if (normalized === 'unpaid') {
    return BillStatus.UNPAID
  }

  if (normalized === 'paid') {
    return BillStatus.PAID
  }

  if (normalized === 'refunded') {
    return BillStatus.REFUNDED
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

export async function GET(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Bills list auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN && authUser.role !== Role.COUNSELOR) {
      return error('仅管理员或咨询师可查看账单列表', 'FORBIDDEN', 403)
    }

    const { searchParams } = new URL(request.url)
    const page = parsePositiveInt(searchParams.get('page'), DEFAULT_PAGE)
    const rawPageSize = parsePositiveInt(searchParams.get('pageSize'), DEFAULT_PAGE_SIZE)
    const pageSize = Math.min(rawPageSize, MAX_PAGE_SIZE)
    const status = parseBillStatus(searchParams.get('status'))
    const startDateRaw = searchParams.get('startDate')
    const endDateRaw = searchParams.get('endDate')
    const startDate = parseIsoDate(startDateRaw)
    const endDate = parseIsoDate(endDateRaw)

    if (status === null) {
      return error('status 参数非法，仅支持 unpaid/paid/refunded', 'INVALID_PARAMS', 400)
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

    const where: Prisma.BillWhereInput = {}
    if (authUser.role === Role.COUNSELOR) {
      where.appointment = {
        is: {
          counselor: {
            is: {
              userId: authUser.userId,
            },
          },
        },
      }
    }

    if (status) {
      where.status = status
    }

    if (startDate || endDate) {
      where.createdAt = {}
      if (startDate) {
        where.createdAt.gte = toDayStart(startDate)
      }
      if (endDate) {
        where.createdAt.lte = toDayEnd(endDate)
      }
    }

    const [total, bills] = await prisma.$transaction([
      prisma.bill.count({ where }),
      prisma.bill.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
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
              visitor: {
                select: {
                  id: true,
                  name: true,
                  phone: true,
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
            },
          },
        },
      }),
    ])

    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize)
    return success(bills, {
      page,
      pageSize,
      total,
      totalPages,
    })
  } catch (err) {
    console.error('Bills list route failed:', err)
    return error('获取账单列表失败，请稍后重试', 'GET_BILLS_FAILED', 500)
  }
}
