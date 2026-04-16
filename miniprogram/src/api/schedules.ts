import { get } from './request'

export interface ScheduleSlot {
  id: string
  counselorId: string
  startTime: string
  endTime: string
  status?: string
  [key: string]: unknown
}

export function getSchedules(counselorId: string, startDate: string, endDate: string) {
  return get<ScheduleSlot[]>('/schedules', {
    counselorId,
    startDate,
    endDate
  })
}
