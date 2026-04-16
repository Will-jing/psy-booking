import { AppointmentStatus, CounselorStatus, Role } from '@prisma/client'
import { AuthError, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

interface RouteContext {
  params: { id: string } | Promise<{ id: string }>
}

interface UpdateCounselorBody {
  title?: string
  specialty?: string
  bio?: string
  pricePerSession?: number
  status?: CounselorStatus
}

function isCounselorStatus(value: unknown): value is CounselorStatus {
  return value === CounselorStatus.ACTIVE || value === CounselorStatus.INACTIVE
}

async function getIdFromContext(context: RouteContext): Promise<string> {
  const params = await context.params
  return params.id
}

export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  try {
    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少咨询师 id', 'INVALID_PARAMS', 400)
    }

    const counselor = await prisma.counselor.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        title: true,
        specialty: true,
        bio: true,
        pricePerSession: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            avatar: true,
            email: true,
            phone: true,
          },
        },
      },
    })

    if (!counselor) {
      return error('咨询师不存在', 'COUNSELOR_NOT_FOUND', 404)
    }

    return success(counselor)
  } catch (err) {
    console.error('Counselor detail route failed:', err)
    return error('获取咨询师详情失败，请稍后重试', 'GET_COUNSELOR_DETAIL_FAILED', 500)
  }
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Counselor update auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少咨询师 id', 'INVALID_PARAMS', 400)
    }

    const body = (await request.json()) as Partial<UpdateCounselorBody>
    const updateData: {
      title?: string
      specialty?: string
      bio?: string
      pricePerSession?: number
      status?: CounselorStatus
    } = {}

    if (typeof body.title !== 'undefined') {
      const value = body.title.trim()
      if (!value) {
        return error('title 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.title = value
    }

    if (typeof body.specialty !== 'undefined') {
      const value = body.specialty.trim()
      if (!value) {
        return error('specialty 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.specialty = value
    }

    if (typeof body.bio !== 'undefined') {
      const value = body.bio.trim()
      if (!value) {
        return error('bio 不能为空', 'INVALID_PARAMS', 400)
      }
      updateData.bio = value
    }

    if (typeof body.pricePerSession !== 'undefined') {
      const parsedPrice = Number(body.pricePerSession)
      if (!Number.isInteger(parsedPrice) || parsedPrice <= 0) {
        return error('pricePerSession 必须是正整数', 'INVALID_PARAMS', 400)
      }
      updateData.pricePerSession = parsedPrice
    }

    if (typeof body.status !== 'undefined') {
      if (!isCounselorStatus(body.status)) {
        return error('status 参数非法，仅支持 ACTIVE 或 INACTIVE', 'INVALID_PARAMS', 400)
      }
      updateData.status = body.status
    }

    if (Object.keys(updateData).length === 0) {
      return error('至少提供一个可更新字段', 'INVALID_PARAMS', 400)
    }

    const existingCounselor = await prisma.counselor.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
      },
    })

    if (!existingCounselor) {
      return error('咨询师不存在', 'COUNSELOR_NOT_FOUND', 404)
    }

    const isAdmin = authUser.role === Role.ADMIN
    const isSelfCounselor =
      authUser.role === Role.COUNSELOR && existingCounselor.userId === authUser.userId

    if (!isAdmin && !isSelfCounselor) {
      return error('仅管理员或本人可修改咨询师档案', 'FORBIDDEN', 403)
    }

    const updatedCounselor = await prisma.counselor.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        userId: true,
        title: true,
        specialty: true,
        bio: true,
        pricePerSession: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            avatar: true,
            email: true,
            phone: true,
          },
        },
      },
    })

    return success(updatedCounselor)
  } catch (err) {
    console.error('Counselor update route failed:', err)
    return error('更新咨询师失败，请稍后重试', 'UPDATE_COUNSELOR_FAILED', 500)
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Counselor delete auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可删除咨询师', 'FORBIDDEN', 403)
    }

    const id = await getIdFromContext(context)
    if (!id) {
      return error('缺少咨询师 id', 'INVALID_PARAMS', 400)
    }

    const counselor = await prisma.counselor.findUnique({
      where: { id },
      select: { id: true },
    })

    if (!counselor) {
      return error('咨询师不存在', 'COUNSELOR_NOT_FOUND', 404)
    }

    const unfinishedAppointmentCount = await prisma.appointment.count({
      where: {
        counselorId: id,
        status: {
          in: [
            AppointmentStatus.PENDING,
            AppointmentStatus.CONFIRMED,
            AppointmentStatus.IN_PROGRESS,
          ],
        },
      },
    })

    if (unfinishedAppointmentCount > 0) {
      return error('存在未完成预约，不能删除咨询师', 'COUNSELOR_HAS_UNFINISHED_APPOINTMENTS', 400)
    }

    const deletedCounselor = await prisma.counselor.update({
      where: { id },
      data: {
        status: CounselorStatus.INACTIVE,
      },
      select: {
        id: true,
        status: true,
      },
    })

    return success(deletedCounselor)
  } catch (err) {
    console.error('Counselor delete route failed:', err)
    return error('删除咨询师失败，请稍后重试', 'DELETE_COUNSELOR_FAILED', 500)
  }
}
