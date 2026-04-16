import jwt from 'jsonwebtoken'
import {
  type AppointmentStatus,
  type BillStatus,
  type CounselorStatus,
  type PaymentMethod,
  type Role,
  type ScheduleStatus,
} from '@prisma/client'
import { vi } from 'vitest'

const DEFAULT_JWT_SECRET = 'test-jwt-secret'

type MockFn = ReturnType<typeof vi.fn>

interface MockModel {
  [key: string]: MockFn
}

export interface MockPrismaClient {
  $transaction: MockFn
  user: MockModel
  counselor: MockModel
  schedule: MockModel
  appointment: MockModel
  bill: MockModel
  room: MockModel
  scriptCategory: MockModel
  scriptTemplate: MockModel
  scriptNode: MockModel
}

export function createMockPrismaClient(): MockPrismaClient {
  return {
    $transaction: vi.fn(),
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    counselor: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    schedule: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    appointment: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    bill: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
      aggregate: vi.fn(),
      groupBy: vi.fn(),
    },
    room: {
      findUnique: vi.fn(),
    },
    scriptCategory: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    scriptTemplate: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    scriptNode: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
  }
}

export function resetMockPrismaClient(mockPrisma: MockPrismaClient): void {
  mockPrisma.$transaction.mockReset()
  const models: MockModel[] = [
    mockPrisma.user,
    mockPrisma.counselor,
    mockPrisma.schedule,
    mockPrisma.appointment,
    mockPrisma.bill,
    mockPrisma.room,
    mockPrisma.scriptCategory,
    mockPrisma.scriptTemplate,
    mockPrisma.scriptNode,
  ]

  for (const model of models) {
    for (const fn of Object.values(model)) {
      fn.mockReset()
    }
  }
}

function ensureJwtSecret(): string {
  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = DEFAULT_JWT_SECRET
  }

  return process.env.JWT_SECRET
}

export function createTestJwtToken(payload: { userId: string; role: Role }): string {
  return jwt.sign(payload, ensureJwtSecret(), { expiresIn: '7d' })
}

export function createAuthHeader(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
  }
}

export function createTestUser(overrides?: Partial<{
  id: string
  name: string
  email: string
  role: Role
  passwordHash: string | null
}>): {
  id: string
  name: string
  email: string
  role: Role
  passwordHash: string | null
} {
  return {
    id: overrides?.id ?? 'user-1',
    name: overrides?.name ?? '测试用户',
    email: overrides?.email ?? 'user@example.com',
    role: overrides?.role ?? ('VISITOR' as Role),
    passwordHash: overrides?.passwordHash ?? 'hashed-password',
  }
}

export function createTestCounselor(overrides?: Partial<{
  id: string
  userId: string
  title: string
  specialty: string
  bio: string
  pricePerSession: number
  status: CounselorStatus
}>): {
  id: string
  userId: string
  title: string
  specialty: string
  bio: string
  pricePerSession: number
  status: CounselorStatus
} {
  return {
    id: overrides?.id ?? 'counselor-1',
    userId: overrides?.userId ?? 'user-counselor-1',
    title: overrides?.title ?? '国家二级心理咨询师',
    specialty: overrides?.specialty ?? '焦虑',
    bio: overrides?.bio ?? '测试咨询师',
    pricePerSession: overrides?.pricePerSession ?? 30000,
    status: overrides?.status ?? ('ACTIVE' as CounselorStatus),
  }
}

export function createTestSchedule(overrides?: Partial<{
  id: string
  counselorId: string
  status: ScheduleStatus
  date: Date
  startTime: Date
  endTime: Date
}>): {
  id: string
  counselorId: string
  status: ScheduleStatus
  date: Date
  startTime: Date
  endTime: Date
} {
  return {
    id: overrides?.id ?? 'schedule-1',
    counselorId: overrides?.counselorId ?? 'counselor-1',
    status: overrides?.status ?? ('AVAILABLE' as ScheduleStatus),
    date: overrides?.date ?? new Date('2026-01-10T00:00:00.000Z'),
    startTime: overrides?.startTime ?? new Date('1970-01-01T09:00:00.000Z'),
    endTime: overrides?.endTime ?? new Date('1970-01-01T10:00:00.000Z'),
  }
}

export function createTestAppointment(overrides?: Partial<{
  id: string
  visitorId: string
  counselorId: string
  scheduleId: string
  roomId: string | null
  appointmentTime: Date
  duration: number
  status: AppointmentStatus
  cancelReason: string | null
}>): {
  id: string
  visitorId: string
  counselorId: string
  scheduleId: string
  roomId: string | null
  appointmentTime: Date
  duration: number
  status: AppointmentStatus
  cancelReason: string | null
} {
  return {
    id: overrides?.id ?? 'appointment-1',
    visitorId: overrides?.visitorId ?? 'visitor-1',
    counselorId: overrides?.counselorId ?? 'counselor-1',
    scheduleId: overrides?.scheduleId ?? 'schedule-1',
    roomId: overrides?.roomId ?? null,
    appointmentTime: overrides?.appointmentTime ?? new Date('2026-01-10T09:00:00.000Z'),
    duration: overrides?.duration ?? 60,
    status: overrides?.status ?? ('PENDING' as AppointmentStatus),
    cancelReason: overrides?.cancelReason ?? null,
  }
}

export function createTestBill(overrides?: Partial<{
  id: string
  appointmentId: string
  amount: number
  status: BillStatus
  paymentMethod: PaymentMethod | null
}>): {
  id: string
  appointmentId: string
  amount: number
  status: BillStatus
  paymentMethod: PaymentMethod | null
} {
  return {
    id: overrides?.id ?? 'bill-1',
    appointmentId: overrides?.appointmentId ?? 'appointment-1',
    amount: overrides?.amount ?? 30000,
    status: overrides?.status ?? ('UNPAID' as BillStatus),
    paymentMethod: overrides?.paymentMethod ?? null,
  }
}

export function createTestScriptCategory(overrides?: Partial<{
  id: string
  name: string
  description: string | null
  sortOrder: number
}>): {
  id: string
  name: string
  description: string | null
  sortOrder: number
} {
  return {
    id: overrides?.id ?? 'category-1',
    name: overrides?.name ?? '焦虑',
    description: overrides?.description ?? '焦虑咨询话术',
    sortOrder: overrides?.sortOrder ?? 0,
  }
}

export function createTestScriptTemplate(overrides?: Partial<{
  id: string
  categoryId: string
  title: string
  content: string
  tags: string[]
}>): {
  id: string
  categoryId: string
  title: string
  content: string
  tags: string[]
} {
  return {
    id: overrides?.id ?? 'template-1',
    categoryId: overrides?.categoryId ?? 'category-1',
    title: overrides?.title ?? '焦虑初诊模板',
    content: overrides?.content ?? '请先描述最近一周的情绪变化。',
    tags: overrides?.tags ?? ['焦虑', '初诊'],
  }
}

export function createTestScriptNode(overrides?: Partial<{
  id: string
  templateId: string
  parentId: string | null
  trigger: string
  response: string
  sortOrder: number
}>): {
  id: string
  templateId: string
  parentId: string | null
  trigger: string
  response: string
  sortOrder: number
} {
  return {
    id: overrides?.id ?? 'node-1',
    templateId: overrides?.templateId ?? 'template-1',
    parentId: overrides?.parentId ?? null,
    trigger: overrides?.trigger ?? '开场',
    response: overrides?.response ?? '欢迎来到咨询会谈。',
    sortOrder: overrides?.sortOrder ?? 0,
  }
}
