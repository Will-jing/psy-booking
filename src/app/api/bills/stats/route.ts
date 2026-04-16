import { BillStatus, Prisma, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

interface CounselorRevenueStat {
  counselorId: string
  counselorName: string
  revenue: number
  count: number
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

function getCurrentMonthRange(): { start: Date; end: Date } {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999),
  )

  return { start, end }
}

export async function GET(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Bill stats auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可查看账单统计', 'FORBIDDEN', 403)
    }

    const { searchParams } = new URL(request.url)
    const startDateRaw = searchParams.get('startDate')
    const endDateRaw = searchParams.get('endDate')
    const parsedStartDate = parseIsoDate(startDateRaw)
    const parsedEndDate = parseIsoDate(endDateRaw)

    if (startDateRaw && !parsedStartDate) {
      return error('startDate 格式非法，必须为 ISO 日期', 'INVALID_PARAMS', 400)
    }

    if (endDateRaw && !parsedEndDate) {
      return error('endDate 格式非法，必须为 ISO 日期', 'INVALID_PARAMS', 400)
    }

    const currentMonth = getCurrentMonthRange()
    const startDate = parsedStartDate ? toDayStart(parsedStartDate) : currentMonth.start
    const endDate = parsedEndDate ? toDayEnd(parsedEndDate) : currentMonth.end

    if (startDate.getTime() > endDate.getTime()) {
      return error('startDate 不能晚于 endDate', 'INVALID_PARAMS', 400)
    }

    const timeWhere: Prisma.BillWhereInput = {
      createdAt: {
        gte: startDate,
        lte: endDate,
      },
    }

    const paidWhere: Prisma.BillWhereInput = {
      ...timeWhere,
      status: BillStatus.PAID,
    }

    const unpaidWhere: Prisma.BillWhereInput = {
      ...timeWhere,
      status: BillStatus.UNPAID,
    }

    const [paidAggregate, unpaidAggregate, appointmentCount, paidCount, paidGroups] =
      await prisma.$transaction([
        prisma.bill.aggregate({
          where: paidWhere,
          _sum: {
            amount: true,
          },
        }),
        prisma.bill.aggregate({
          where: unpaidWhere,
          _sum: {
            amount: true,
          },
        }),
        prisma.bill.count({
          where: timeWhere,
        }),
        prisma.bill.count({
          where: paidWhere,
        }),
        prisma.bill.groupBy({
          by: ['appointmentId'],
          where: paidWhere,
          _sum: {
            amount: true,
          },
          _count: {
            _all: true,
          },
        }),
      ])

    const appointmentIds = paidGroups.map((group) => group.appointmentId)
    const appointments =
      appointmentIds.length > 0
        ? await prisma.appointment.findMany({
            where: {
              id: {
                in: appointmentIds,
              },
            },
            select: {
              id: true,
              counselorId: true,
              counselor: {
                select: {
                  user: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
            },
          })
        : []

    const appointmentCounselorMap = new Map(
      appointments.map((appointment) => [
        appointment.id,
        {
          counselorId: appointment.counselorId,
          counselorName: appointment.counselor.user.name,
        },
      ]),
    )

    const counselorStatsMap = new Map<string, CounselorRevenueStat>()
    for (const group of paidGroups) {
      const counselorRef = appointmentCounselorMap.get(group.appointmentId)
      if (!counselorRef) {
        continue
      }

      const current =
        counselorStatsMap.get(counselorRef.counselorId) ||
        ({
          counselorId: counselorRef.counselorId,
          counselorName: counselorRef.counselorName,
          revenue: 0,
          count: 0,
        } satisfies CounselorRevenueStat)

      current.revenue += group._sum.amount ?? 0
      current.count += group._count._all
      counselorStatsMap.set(counselorRef.counselorId, current)
    }

    const counselorStats = Array.from(counselorStatsMap.values()).sort((a, b) => {
      if (b.revenue !== a.revenue) {
        return b.revenue - a.revenue
      }
      return b.count - a.count
    })

    return success({
      totalRevenue: paidAggregate._sum.amount ?? 0,
      totalUnpaid: unpaidAggregate._sum.amount ?? 0,
      appointmentCount,
      paidCount,
      counselorStats,
    })
  } catch (err) {
    console.error('Bill stats route failed:', err)
    return error('获取账单统计失败，请稍后重试', 'GET_BILL_STATS_FAILED', 500)
  }
}
