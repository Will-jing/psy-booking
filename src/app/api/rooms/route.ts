import { Prisma, Role, RoomStatus } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface CreateRoomBody {
  name?: string
  location?: string
  capacity?: number
  equipment?: Prisma.JsonObject
}

function isJsonObject(value: unknown): value is Prisma.JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function GET(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Room list auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const where: Prisma.RoomWhereInput =
      authUser.role === Role.ADMIN ? {} : { status: RoomStatus.ACTIVE }

    const rooms = await prisma.room.findMany({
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

    return success(rooms)
  } catch (err) {
    console.error('Room list route failed:', err)
    return error('获取咨询室列表失败，请稍后重试', 'GET_ROOMS_FAILED', 500)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Room create auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可创建咨询室', 'FORBIDDEN', 403)
    }

    let body
    try {
      body = (await request.json()) as CreateRoomBody
    } catch (parseError) {
      console.error('Room create body parse failed:', parseError)
      return error('请求体必须为 JSON 对象', 'INVALID_PARAMS', 400)
    }

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const location = typeof body.location === 'string' ? body.location.trim() : ''

    if (!name || !location) {
      return error('name 和 location 为必填字段', 'INVALID_PARAMS', 400)
    }

    const createData: Prisma.RoomCreateInput = {
      name,
      location,
    }

    if (typeof body.capacity !== 'undefined') {
      const capacity = Number(body.capacity)
      if (!Number.isInteger(capacity) || capacity <= 0) {
        return error('capacity 必须是正整数', 'INVALID_PARAMS', 400)
      }
      createData.capacity = capacity
    }

    if (typeof body.equipment !== 'undefined') {
      if (!isJsonObject(body.equipment)) {
        return error('equipment 必须为 JSON 对象', 'INVALID_PARAMS', 400)
      }
      createData.equipment = body.equipment
    }

    const createdRoom = await prisma.room.create({
      data: createData,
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

    return success(createdRoom)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Room create conflict:', err)
      return error('咨询室名称已存在', 'CONFLICT', 409)
    }

    console.error('Room create route failed:', err)
    return error('创建咨询室失败，请稍后重试', 'CREATE_ROOM_FAILED', 500)
  }
}
