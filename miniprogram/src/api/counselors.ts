import { get } from './request'

export interface CounselorListParams {
  page?: number
  pageSize?: number
  keyword?: string
  tags?: string[]
  [key: string]: unknown
}

export interface CounselorItem {
  id: string
  name: string
  title?: string
  avatar?: string
  intro?: string
  [key: string]: unknown
}

export interface CounselorListResult {
  items: CounselorItem[]
  total: number
  page: number
  pageSize: number
}

export function getCounselors(params: CounselorListParams = {}) {
  return get<CounselorListResult>('/counselors', params)
}

export function getCounselorDetail(id: string) {
  return get<CounselorItem>(`/counselors/${id}`)
}
