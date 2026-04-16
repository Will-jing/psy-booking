import { CounselorStatus, Prisma } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import type { AuthUser } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'
import { Role } from '@/types'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const HH_MM_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

interface CreateScheduleBody {
  counselorId: string
  date: string
  startTime: string
  endTime: string
}

function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) {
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

function parseTime(value: unknown): Date | null {
  if (typeof value !== 'string' || !HH_MM_PATTERN.test(value)) {
    return null
  }

  const parsed = new Date(`1970-01-01T${value}:00Z`)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  return parsed
}

function canManageCounselor(authUser: AuthUser, counselorUserId: string): boolean {
  const isAdmin = authUser.role === Role.ADMIN
  const isSelfCounselor = authUser.role === Role.COUNSELOR && authUser.userId === counselorUserId
  return isAdmin || isSelfCounselor
}

export async function GET(request: Request): Promise<Response> {
  try {
    const { searchParams } = new URL(request.url)
    const counselorId = searchParams.get('counselorId')?.trim()
    const startDateRaw = searchParams.get('startDate')
    const endDateRaw = searchParams.get('endDate')

    if (!counselorId) {
      return error('counselorId 为必填参数', 'INVALID_PARAMS', 400)
    }

    const startDate = startDateRaw ? parseIsoDate(startDateRaw) : null
    const endDate = endDateRaw ? parseIsoDate(endDateRaw) : null

    if (startDateRaw && !startDate) {
      return error('startDate 格式非法，必须为 ISO 日期', 'INVALID_PARAMS', 400)
    }

    if (endDateRaw && !endDate) {
      return error('endDate 格式非法，必须为 ISO 日期', 'INVALID_PARAMS', 400)
    }

    if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
      return error('startDate 不能晚于 endDate', 'INVALID_PARAMS', 400)
    }

    const where: Prisma.ScheduleWhereInput = { counselorId }

    if (startDate || endDate) {
      where.date = {}
      if (startDate) {
        where.date.gte = startDate
      }
      if (endDate) {
        where.date.lte = endDate
      }
    }

    const schedules = await prisma.schedule.findMany({
      where,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      select: {
        id: true,
        counselorId: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        createdAt: true,
      },
    })

    return success(schedules)
  } catch (err) {
    console.error('Schedule list route failed:', err)
    return error('获取排班列表失败，请稍后重试', 'GET_SCHEDULES_FAILED', 500)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Schedule create auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const body = (await request.json()) as Partial<CreateScheduleBody>
    const counselorId = body.counselorId?.trim()
    const date = parseIsoDate(body.date)
    const startTime = parseTime(body.startTime)
    const endTime = parseTime(body.endTime)

    if (!counselorId || !date || !startTime || !endTime) {
      return error('缺少必填字段或字段格式非法', 'INVALID_PARAMS', 400)
    }

    if (endTime.getTime() <= startTime.getTime()) {
      return error('endTime 必须晚于 startTime', 'INVALID_PARAMS', 400)
    }

    const counselor = await prisma.counselor.findUnique({
      where: { id: counselorId },
      select: {
        id: true,
        userId: true,
        status: true,
      },
    })

    if (!counselor) {
      return error('咨询师不存在', 'COUNSELOR_NOT_FOUND', 404)
    }

    if (counselor.status !== CounselorStatus.ACTIVE) {
      return error('咨询师状态非 ACTIVE，不能创建排班', 'COUNSELOR_INACTIVE', 400)
    }

    if (!canManageCounselor(authUser, counselor.userId)) {
      return error('仅管理员或本人可创建排班', 'FORBIDDEN', 403)
    }

    const created = await prisma.schedule.create({
      data: {
        counselorId,
        date,
        startTime,
        endTime,
      },
      select: {
        id: true,
        counselorId: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        createdAt: true,
      },
    })

    return success(created)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Schedule create conflict:', err)
      return error('该时段排班已存在', 'SCHEDULE_CONFLICT', 409)
    }

    console.error('Schedule create route failed:', err)
    return error('创建排班失败，请稍后重试', 'CREATE_SCHEDULE_FAILED', 500)
  }
}
