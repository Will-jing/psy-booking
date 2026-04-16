import { AppointmentStatus, Prisma, RoomStatus } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

const DEFAULT_DURATION = 50
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/

function parseDateTime(dateValue: string, timeValue: string): Date | null {
  if (!ISO_DATE_PATTERN.test(dateValue) || !TIME_PATTERN.test(timeValue)) {
    return null
  }

  const normalizedTime = timeValue.length === 5 ? `${timeValue}:00` : timeValue
  const isoDateTime = `${dateValue}T${normalizedTime}.000Z`
  const parsed = new Date(isoDateTime)

  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  const expectedPrefix = `${dateValue}T${normalizedTime}`
  if (!parsed.toISOString().startsWith(expectedPrefix)) {
    return null
  }

  return parsed
}

function parseDuration(value: string | null): number | null {
  if (!value) {
    return DEFAULT_DURATION
  }

  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null
  }

  return parsed
}

export async function GET(request: Request): Promise<Response> {
  try {
    try {
      await requireAuth(request)
    } catch (authError) {
      console.error('Room availability auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const { searchParams } = new URL(request.url)
    const date = searchParams.get('date')
    const startTime = searchParams.get('startTime')
    const duration = parseDuration(searchParams.get('duration'))

    if (!date || !startTime) {
      return error('date 和 startTime 为必填参数', 'INVALID_PARAMS', 400)
    }

    if (duration === null) {
      return error('duration 必须是正整数（分钟）', 'INVALID_PARAMS', 400)
    }

    const requestedStart = parseDateTime(date, startTime)
    if (!requestedStart) {
      return error('date 或 startTime 格式非法', 'INVALID_PARAMS', 400)
    }

    const requestedEnd = new Date(requestedStart.getTime() + duration * 60 * 1000)

    const conflictingRoomRows = await prisma.$queryRaw<Array<{ roomId: string }>>(Prisma.sql`
      SELECT DISTINCT "roomId"
      FROM "appointments"
      WHERE "roomId" IS NOT NULL
        AND "status" IN (${AppointmentStatus.CONFIRMED}, ${AppointmentStatus.IN_PROGRESS})
        AND "appointmentTime" < ${requestedEnd}
        AND ("appointmentTime" + ("duration" * INTERVAL '1 minute')) > ${requestedStart}
    `)

    const conflictedRoomIds = conflictingRoomRows.map((row) => row.roomId)

    const where: Prisma.RoomWhereInput = {
      status: RoomStatus.ACTIVE,
    }

    if (conflictedRoomIds.length > 0) {
      where.id = { notIn: conflictedRoomIds }
    }

    const availableRooms = await prisma.room.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        name: true,
        location: true,
        capacity: true,
        equipment: true,
        status: true,
        createdAt: true,
      },
    })

    return success(availableRooms)
  } catch (err) {
    console.error('Room availability route failed:', err)
    return error('查询可用咨询室失败，请稍后重试', 'GET_ROOM_AVAILABILITY_FAILED', 500)
  }
}
