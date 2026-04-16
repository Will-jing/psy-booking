import { Prisma, ScheduleStatus } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import type { AuthUser } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'
import { Role } from '@/types'

const HH_MM_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface UpdateScheduleBody {
  status?: ScheduleStatus
  startTime?: string
  endTime?: string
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

function isUpdatableStatus(value: unknown): value is ScheduleStatus {
  return value === ScheduleStatus.AVAILABLE || value === ScheduleStatus.BLOCKED
}

function canManageCounselor(authUser: AuthUser, counselorUserId: string): boolean {
  const isAdmin = authUser.role === Role.ADMIN
  const isSelfCounselor = authUser.role === Role.COUNSELOR && authUser.userId === counselorUserId
  return isAdmin || isSelfCounselor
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
      console.error('Schedule update auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少排班 id', 'INVALID_PARAMS', 400)
    }

    const existingSchedule = await prisma.schedule.findUnique({
      where: { id },
      select: {
        id: true,
        counselorId: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        counselor: {
          select: {
            userId: true,
          },
        },
      },
    })

    if (!existingSchedule) {
      return error('排班不存在', 'SCHEDULE_NOT_FOUND', 404)
    }

    if (!canManageCounselor(authUser, existingSchedule.counselor.userId)) {
      return error('仅管理员或本人可更新排班', 'FORBIDDEN', 403)
    }

    if (existingSchedule.status === ScheduleStatus.BOOKED) {
      return error('已 BOOKED 的排班不可修改', 'SCHEDULE_BOOKED', 409)
    }

    if (existingSchedule.status !== ScheduleStatus.AVAILABLE) {
      return error('仅 AVAILABLE 状态的排班可更新', 'SCHEDULE_NOT_EDITABLE', 400)
    }

    const body = (await request.json()) as Partial<UpdateScheduleBody>
    const updateData: {
      status?: ScheduleStatus
      startTime?: Date
      endTime?: Date
    } = {}

    if (typeof body.status !== 'undefined') {
      if (!isUpdatableStatus(body.status)) {
        return error('status 仅支持 AVAILABLE 或 BLOCKED', 'INVALID_PARAMS', 400)
      }
      updateData.status = body.status
    }

    if (typeof body.startTime !== 'undefined') {
      const parsedStartTime = parseTime(body.startTime)
      if (!parsedStartTime) {
        return error('startTime 格式非法，必须为 HH:mm', 'INVALID_PARAMS', 400)
      }
      updateData.startTime = parsedStartTime
    }

    if (typeof body.endTime !== 'undefined') {
      const parsedEndTime = parseTime(body.endTime)
      if (!parsedEndTime) {
        return error('endTime 格式非法，必须为 HH:mm', 'INVALID_PARAMS', 400)
      }
      updateData.endTime = parsedEndTime
    }

    if (Object.keys(updateData).length === 0) {
      return error('至少提供一个可更新字段', 'INVALID_PARAMS', 400)
    }

    const nextStartTime = updateData.startTime ?? existingSchedule.startTime
    const nextEndTime = updateData.endTime ?? existingSchedule.endTime
    if (nextEndTime.getTime() <= nextStartTime.getTime()) {
      return error('endTime 必须晚于 startTime', 'INVALID_PARAMS', 400)
    }

    const updatedSchedule = await prisma.schedule.update({
      where: { id },
      data: updateData,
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

    return success(updatedSchedule)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Schedule update conflict:', err)
      return error('该时段排班已存在', 'SCHEDULE_CONFLICT', 409)
    }

    console.error('Schedule update route failed:', err)
    return error('更新排班失败，请稍后重试', 'UPDATE_SCHEDULE_FAILED', 500)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Schedule delete auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少排班 id', 'INVALID_PARAMS', 400)
    }

    const existingSchedule = await prisma.schedule.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        counselor: {
          select: {
            userId: true,
          },
        },
      },
    })

    if (!existingSchedule) {
      return error('排班不存在', 'SCHEDULE_NOT_FOUND', 404)
    }

    if (!canManageCounselor(authUser, existingSchedule.counselor.userId)) {
      return error('仅管理员或本人可删除排班', 'FORBIDDEN', 403)
    }

    if (existingSchedule.status === ScheduleStatus.BOOKED) {
      return error('已 BOOKED 的排班不可删除', 'SCHEDULE_BOOKED', 409)
    }

    if (existingSchedule.status !== ScheduleStatus.AVAILABLE) {
      return error('仅 AVAILABLE 状态的排班可删除', 'SCHEDULE_NOT_DELETABLE', 400)
    }

    const deletedSchedule = await prisma.schedule.delete({
      where: { id },
      select: {
        id: true,
      },
    })

    return success(deletedSchedule)
  } catch (err) {
    console.error('Schedule delete route failed:', err)
    return error('删除排班失败，请稍后重试', 'DELETE_SCHEDULE_FAILED', 500)
  }
}
