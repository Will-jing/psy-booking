import { del, get, post } from './request'

export interface CreateAppointmentPayload {
  counselorId: string
  scheduleId: string
  contactName: string
  contactPhone: string
  note?: string
  [key: string]: unknown
}

export interface AppointmentItem {
  id: string
  counselorId: string
  scheduleId: string
  status: string
  createdAt: string
  [key: string]: unknown
}

export interface AppointmentListParams {
  page?: number
  pageSize?: number
  status?: string
  [key: string]: unknown
}

export interface AppointmentListResult {
  items: AppointmentItem[]
  total: number
  page: number
  pageSize: number
}

export function createAppointment(data: CreateAppointmentPayload) {
  return post<AppointmentItem>('/appointments', data)
}

export function getMyAppointments(params: AppointmentListParams = {}) {
  return get<AppointmentListResult>('/appointments/me', params)
}

export function getAppointmentDetail(id: string) {
  return get<AppointmentItem>(`/appointments/${id}`)
}

export function cancelAppointment(id: string, reason: string) {
  return del<void>(`/appointments/${id}`, { reason })
}
