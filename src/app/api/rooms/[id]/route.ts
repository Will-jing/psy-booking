import { AppointmentStatus, Prisma, Role, RoomStatus } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface UpdateRoomBody {
  name?: string
  location?: string
  capacity?: number
  equipment?: Prisma.JsonObject
  status?: RoomStatus
}

function isJsonObject(value: unknown): value is Prisma.JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function getIdFromContext(context: RouteContext): Promise<string> {
  const params = await context.params
  return params.id
}

function isRoomStatus(value: unknown): value is RoomStatus {
  return value === RoomStatus.ACTIVE || value === RoomStatus.INACTIVE
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    try {
      await requireAuth(request)
    } catch (authError) {
      console.error('Room detail auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少咨询室 id', 'INVALID_PARAMS', 400)
    }

    const room = await prisma.room.findUnique({
      where: { id },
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

    if (!room) {
      return error('咨询室不存在', 'ROOM_NOT_FOUND', 404)
    }

    return success(room)
  } catch (err) {
    console.error('Room detail route failed:', err)
    return error('获取咨询室详情失败，请稍后重试', 'GET_ROOM_DETAIL_FAILED', 500)
  }
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Room update auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可更新咨询室', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少咨询室 id', 'INVALID_PARAMS', 400)
    }

    let body
    try {
      body = (await request.json()) as UpdateRoomBody
    } catch (parseError) {
      console.error('Room update body parse failed:', parseError)
      return error('请求体必须为 JSON 对象', 'INVALID_PARAMS', 400)
    }

    const updateData: Prisma.RoomUpdateInput = {}

    if (typeof body.name !== 'undefined') {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        return error('name 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.name = body.name.trim()
    }

    if (typeof body.location !== 'undefined') {
      if (typeof body.location !== 'string' || !body.location.trim()) {
        return error('location 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.location = body.location.trim()
    }

    if (typeof body.capacity !== 'undefined') {
      const capacity = Number(body.capacity)
      if (!Number.isInteger(capacity) || capacity <= 0) {
        return error('capacity 必须是正整数', 'INVALID_PARAMS', 400)
      }
      updateData.capacity = capacity
    }

    if (typeof body.equipment !== 'undefined') {
      if (!isJsonObject(body.equipment)) {
        return error('equipment 必须为 JSON 对象', 'INVALID_PARAMS', 400)
      }
      updateData.equipment = body.equipment
    }

    if (typeof body.status !== 'undefined') {
      if (!isRoomStatus(body.status)) {
        return error('status 参数非法，仅支持 ACTIVE 或 INACTIVE', 'INVALID_PARAMS', 400)
      }
      updateData.status = body.status
    }

    if (Object.keys(updateData).length === 0) {
      return error('至少提供一个可更新字段', 'INVALID_PARAMS', 400)
    }

    const existingRoom = await prisma.room.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!existingRoom) {
      return error('咨询室不存在', 'ROOM_NOT_FOUND', 404)
    }

    const updatedRoom = await prisma.room.update({
      where: { id },
      data: updateData,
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

    return success(updatedRoom)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Room update conflict:', err)
      return error('咨询室名称已存在', 'CONFLICT', 409)
    }

    console.error('Room update route failed:', err)
    return error('更新咨询室失败，请稍后重试', 'UPDATE_ROOM_FAILED', 500)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Room delete auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可删除咨询室', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少咨询室 id', 'INVALID_PARAMS', 400)
    }

    const room = await prisma.room.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
      },
    })

    if (!room) {
      return error('咨询室不存在', 'ROOM_NOT_FOUND', 404)
    }

    const futureAppointmentCount = await prisma.appointment.count({
      where: {
        roomId: id,
        status: {
          in: [
            AppointmentStatus.PENDING,
            AppointmentStatus.CONFIRMED,
            AppointmentStatus.IN_PROGRESS,
          ],
        },
        appointmentTime: {
          gt: new Date(),
        },
      },
    })

    if (futureAppointmentCount > 0) {
      return error('该咨询室存在未来预约，不能删除', 'ROOM_HAS_FUTURE_APPOINTMENTS', 400)
    }

    if (room.status === RoomStatus.INACTIVE) {
      return success({
        id: room.id,
        status: room.status,
      })
    }

    const deletedRoom = await prisma.room.update({
      where: { id },
      data: {
        status: RoomStatus.INACTIVE,
      },
      select: {
        id: true,
        status: true,
      },
    })

    return success(deletedRoom)
  } catch (err) {
    console.error('Room delete route failed:', err)
    return error('删除咨询室失败，请稍后重试', 'DELETE_ROOM_FAILED', 500)
  }
}
