import { Prisma, CounselorStatus, Role } from '@prisma/client'
import { AuthError, hashPassword, requireAuth } from '@/lib/auth'
import { error, success } from '@/lib/api-response'
import { prisma } from '@/lib/prisma'

const DEFAULT_PAGE = 1
const DEFAULT_PAGE_SIZE = 10
const MAX_PAGE_SIZE = 100

interface CreateCounselorBody {
  name: string
  email: string
  password: string
  phone?: string
  title: string
  specialty: string
  bio: string
  pricePerSession: number
}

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

function parseStatus(value: string | null): CounselorStatus | undefined | null {
  if (!value) {
    return undefined
  }

  if (value === CounselorStatus.ACTIVE || value === CounselorStatus.INACTIVE) {
    return value
  }

  return null
}

export async function GET(request: Request): Promise<Response> {
  try {
    const { searchParams } = new URL(request.url)
    const page = parsePositiveInt(searchParams.get('page'), DEFAULT_PAGE)
    const rawPageSize = parsePositiveInt(searchParams.get('pageSize'), DEFAULT_PAGE_SIZE)
    const pageSize = Math.min(rawPageSize, MAX_PAGE_SIZE)
    const keyword = searchParams.get('keyword')?.trim()
    const status = parseStatus(searchParams.get('status'))

    if (status === null) {
      return error('status 参数非法，仅支持 ACTIVE 或 INACTIVE', 'INVALID_PARAMS', 400)
    }

    const where: Prisma.CounselorWhereInput = {}

    if (status) {
      where.status = status
    }

    if (keyword) {
      where.OR = [
        {
          specialty: {
            contains: keyword,
            mode: 'insensitive',
          },
        },
        {
          user: {
            name: {
              contains: keyword,
              mode: 'insensitive',
            },
          },
        },
      ]
    }

    const [total, counselors] = await prisma.$transaction([
      prisma.counselor.count({ where }),
      prisma.counselor.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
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
            },
          },
        },
      }),
    ])

    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize)

    return success(counselors, {
      page,
      pageSize,
      total,
      totalPages,
    })
  } catch (err) {
    console.error('Counselors list route failed:', err)
    return error('获取咨询师列表失败，请稍后重试', 'GET_COUNSELORS_FAILED', 500)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    let authUser
    try {
      authUser = await requireAuth(request)
    } catch (authError) {
      console.error('Counselor create auth failed:', authError)
      if (authError instanceof AuthError) {
        return error(authError.message, authError.code, authError.status)
      }

      return error('登录状态异常', 'UNAUTHORIZED', 401)
    }

    if (authUser.role !== Role.ADMIN) {
      return error('仅管理员可创建咨询师', 'FORBIDDEN', 403)
    }

    const body = (await request.json()) as Partial<CreateCounselorBody>

    const name = body.name?.trim()
    const email = body.email?.trim().toLowerCase()
    const password = body.password?.trim()
    const phone = body.phone?.trim()
    const title = body.title?.trim()
    const specialty = body.specialty?.trim()
    const bio = body.bio?.trim()
    const parsedPricePerSession = Number(body.pricePerSession)

    const hasRequiredFields =
      Boolean(name) &&
      Boolean(email) &&
      Boolean(password) &&
      Boolean(title) &&
      Boolean(specialty) &&
      Boolean(bio) &&
      Number.isInteger(parsedPricePerSession) &&
      parsedPricePerSession > 0

    if (!hasRequiredFields) {
      return error('缺少必填字段或字段格式非法', 'INVALID_PARAMS', 400)
    }

    const passwordHash = await hashPassword(password as string)

    const createdCounselor = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: name as string,
          email: email as string,
          phone: phone || null,
          role: Role.COUNSELOR,
          passwordHash,
        },
      })

      return tx.counselor.create({
        data: {
          userId: user.id,
          title: title as string,
          specialty: specialty as string,
          bio: bio as string,
          pricePerSession: parsedPricePerSession,
        },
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
    })

    return success(createdCounselor)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.error('Counselor create conflict:', err)
      return error('邮箱或手机号已存在', 'CONFLICT', 409)
    }

    console.error('Counselor create route failed:', err)
    return error('创建咨询师失败，请稍后重试', 'CREATE_COUNSELOR_FAILED', 500)
  }
}
