import { CounselorStatus, Prisma } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import type { AuthUser } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'
import { Role } from '@/types'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const HH_MM_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

interface WeeklySlotInput {
  dayOfWeek: number
  startTime: string
  endTime: string
}

interface BatchCreateBody {
  counselorId: string
  startDate: string
  endDate: string
  weeklySlots: WeeklySlotInput[]
}

interface NormalizedWeeklySlot {
  dayOfWeek: number
  startTime: Date
  endTime: Date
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

function normalizeWeeklySlots(value: unknown): NormalizedWeeklySlot[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null
  }

  const normalized: NormalizedWeeklySlot[] = []
  for (const slot of value) {
    if (typeof slot !== 'object' || slot === null) {
      return null
    }

    const dayOfWeek = (slot as Partial<WeeklySlotInput>).dayOfWeek
    const startTime = parseTime((slot as Partial<WeeklySlotInput>).startTime)
    const endTime = parseTime((slot as Partial<WeeklySlotInput>).endTime)

    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
      return null
    }

    if (!startTime || !endTime || endTime.getTime() <= startTime.getTime()) {
      return null
    }

    normalized.push({ dayOfWeek, startTime, endTime })
  }

  return normalized
}

function buildDateList(startDate: Date, endDate: Date): Date[] {
  const dates: Date[] = []
  const cursor = new Date(startDate)

  while (cursor.getTime() <= endDate.getTime()) {
    dates.push(new Date(cursor))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }

  return dates
}

export async function POST(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Batch schedule create auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const body = (await request.json()) as Partial<BatchCreateBody>
    const counselorId = body.counselorId?.trim()
    const startDate = parseIsoDate(body.startDate)
    const endDate = parseIsoDate(body.endDate)
    const weeklySlots = normalizeWeeklySlots(body.weeklySlots)

    if (!counselorId || !startDate || !endDate || !weeklySlots) {
      return error('缺少必填字段或字段格式非法', 'INVALID_PARAMS', 400)
    }

    if (startDate.getTime() > endDate.getTime()) {
      return error('startDate 不能晚于 endDate', 'INVALID_PARAMS', 400)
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
      return error('仅管理员或本人可批量创建排班', 'FORBIDDEN', 403)
    }

    const slotByDay = new Map<number, NormalizedWeeklySlot[]>()
    for (const slot of weeklySlots) {
      const group = slotByDay.get(slot.dayOfWeek) ?? []
      group.push(slot)
      slotByDay.set(slot.dayOfWeek, group)
    }

    const allDates = buildDateList(startDate, endDate)
    const records: Prisma.ScheduleCreateManyInput[] = []

    for (const date of allDates) {
      const dayOfWeek = date.getUTCDay()
      const slots = slotByDay.get(dayOfWeek)
      if (!slots || slots.length === 0) {
        continue
      }

      const dateStr = date.toISOString().slice(0, 10)
      for (const slot of slots) {
        records.push({
          counselorId,
          date: new Date(dateStr),
          startTime: slot.startTime,
          endTime: slot.endTime,
        })
      }
    }

    if (records.length === 0) {
      return success({
        createdCount: 0,
        skippedCount: 0,
      })
    }

    const createResult = await prisma.$transaction(async (tx) => {
      return tx.schedule.createMany({
        data: records,
        skipDuplicates: true,
      })
    })

    const createdCount = createResult.count
    const skippedCount = records.length - createdCount

    return success({
      createdCount,
      skippedCount,
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Batch schedule create conflict:', err)
      return error('部分时段排班冲突，请检查输入', 'SCHEDULE_CONFLICT', 409)
    }

    console.error('Batch schedule create route failed:', err)
    return error('批量创建排班失败，请稍后重试', 'BATCH_CREATE_SCHEDULE_FAILED', 500)
  }
}
