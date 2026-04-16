import type {
  Appointment,
  Bill,
  Counselor,
  Room,
  Schedule,
  ScriptCategory,
  ScriptNode,
  ScriptTemplate,
  User,
} from '@prisma/client'

export {
  AppointmentStatus,
  BillStatus,
  CounselorStatus,
  PaymentMethod,
  Role,
  RoomStatus,
  ScheduleStatus,
} from '@prisma/client'

export type {
  Appointment,
  Bill,
  Counselor,
  Room,
  Schedule,
  ScriptCategory,
  ScriptNode,
  ScriptTemplate,
  User,
}

export interface PaginationParams {
  page?: number
  pageSize?: number
}

export interface LoginRequestDTO {
  email: string
  password: string
}

export interface CreateAppointmentRequestDTO {
  counselorId: string
  scheduleId: string
  roomId?: string
  notes?: string
}

export interface UpdateAppointmentStatusRequestDTO {
  status: import('@prisma/client').AppointmentStatus
  cancelReason?: string
}

export interface CounselorCardDTO {
  counselor: Counselor
  user: Pick<User, 'id' | 'name' | 'avatar'>
}

export interface AppointmentDetailDTO {
  appointment: Appointment
  visitor: Pick<User, 'id' | 'name' | 'phone' | 'avatar'>
  counselor: CounselorCardDTO
  room: Room | null
  bill: Bill | null
}

export interface ScriptTemplateDetailDTO {
  template: ScriptTemplate
  category: ScriptCategory
  nodes: ScriptNode[]
}

export interface PaginatedResult<T> {
  list: T[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}
