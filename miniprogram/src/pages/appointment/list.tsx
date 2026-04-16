import Taro, { usePullDownRefresh, useReachBottom } from '@tarojs/taro'
import { Text, View } from '@tarojs/components'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { getMyAppointments } from '../../api/appointments'
import AppointmentCard, { AppointmentCardData } from '../../components/AppointmentCard'
import { requireLogin } from '../../utils/auth'

import './list.scss'

const PAGE_SIZE = 10

const STATUS_TABS = [
  { key: 'all', label: '全部', apiStatus: undefined },
  { key: 'pending', label: '待确认', apiStatus: 'PENDING' },
  { key: 'confirmed', label: '已确认', apiStatus: 'CONFIRMED' },
  { key: 'completed', label: '已完成', apiStatus: 'COMPLETED' },
  { key: 'cancelled', label: '已取消', apiStatus: 'CANCELLED' }
] as const

type TabKey = (typeof STATUS_TABS)[number]['key']

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') {
    return {}
  }
  return value as Record<string, unknown>
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }
  return 0
}

function asOptionalNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }
  return null
}

function toDate(value: unknown): Date | null {
  if (!value) {
    return null
  }

  const parsed = new Date(`${value}`)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }
  return parsed
}

function extractTime(value: unknown): string {
  const raw = asString(value)
  const matched = raw.match(/(\d{2}:\d{2})/)
  if (matched) {
    return matched[1]
  }

  const date = toDate(value)
  if (!date) {
    return ''
  }
  return formatTime(date)
}

function formatDate(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatTime(date: Date): string {
  const hh = `${date.getHours()}`.padStart(2, '0')
  const mm = `${date.getMinutes()}`.padStart(2, '0')
  return `${hh}:${mm}`
}

function normalizeDateTime(item: Record<string, unknown>): { dateText: string; timeText: string } {
  const schedule = asRecord(item.schedule)
  const appointmentAt = toDate(item.appointmentTime ?? item.appointment_time)
  const scheduleDate = toDate(schedule.date)
  const scheduleStart = toDate(schedule.startTime ?? item.startTime)
  const scheduleEnd = toDate(schedule.endTime ?? item.endTime)
  const scheduleStartText = extractTime(schedule.startTime ?? item.startTime)
  const scheduleEndText = extractTime(schedule.endTime ?? item.endTime)
  const duration = asNumber(item.duration) || 50

  const date = scheduleDate || appointmentAt
  const start = scheduleStart || appointmentAt
  const end =
    scheduleEnd ||
    (start
      ? new Date(start.getTime() + duration * 60 * 1000)
      : null)

  return {
    dateText: date ? formatDate(date) : '--',
    timeText:
      scheduleStartText && scheduleEndText
        ? `${scheduleStartText} - ${scheduleEndText}`
        : start && end
          ? `${formatTime(start)} - ${formatTime(end)}`
          : '--:--'
  }
}

function normalizeAppointmentItem(item: unknown): AppointmentCardData {
  const record = asRecord(item)
  const counselor = asRecord(record.counselor)
  const counselorUser = asRecord(counselor.user)
  const bill = asRecord(record.bill)
  const dateTime = normalizeDateTime(record)

  const fee =
    asNumber(bill.amount) ||
    asNumber(record.amount) ||
    asNumber(record.pricePerSession) ||
    asNumber(counselor.pricePerSession)

  const id =
    asString(record.id) ||
    asString(record.appointmentId) ||
    asString(record.scheduleId) ||
    `${asString(record.counselorId)}-${asString(record.appointmentTime)}`

  return {
    id: id || 'appointment',
    counselorName:
      asString(record.counselorName) ||
      asString(counselor.name) ||
      asString(counselorUser.name) ||
      '心理咨询师',
    counselorAvatar:
      asString(record.counselorAvatar) ||
      asString(counselor.avatar) ||
      asString(counselorUser.avatar),
    status: asString(record.status) || 'PENDING',
    fee,
    dateText: dateTime.dateText,
    timeText: dateTime.timeText
  }
}

function normalizeListResult(payload: unknown): { items: unknown[]; total: number | null } {
  if (Array.isArray(payload)) {
    return {
      items: payload,
      total: null
    }
  }

  const record = asRecord(payload)
  const pagination = asRecord(record.pagination)
  const totalFromPagination = asOptionalNumber(pagination.total)
  const totalFromRoot = asOptionalNumber(record.total)
  const total = totalFromRoot ?? totalFromPagination

  if (Array.isArray(record.items)) {
    return {
      items: record.items,
      total
    }
  }

  if (Array.isArray(record.list)) {
    return {
      items: record.list,
      total
    }
  }

  return {
    items: [],
    total: null
  }
}

export default function AppointmentListPage() {
  const loadingRef = useRef(false)
  const listRef = useRef<AppointmentCardData[]>([])

  const [activeTab, setActiveTab] = useState<TabKey>('all')
  const [appointments, setAppointments] = useState<AppointmentCardData[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [initLoaded, setInitLoaded] = useState(false)

  const activeFilter = useMemo(
    () => STATUS_TABS.find((item) => item.key === activeTab) || STATUS_TABS[0],
    [activeTab]
  )

  const fetchAppointments = useCallback(
    async (targetPage: number, append: boolean, stopPullDown = false) => {
      if (loadingRef.current) {
        if (stopPullDown) {
          Taro.stopPullDownRefresh()
        }
        return
      }

      loadingRef.current = true
      setLoading(true)

      try {
        await requireLogin()
        const result = await getMyAppointments({
          page: targetPage,
          pageSize: PAGE_SIZE,
          status: activeFilter.apiStatus
        })
        const parsed = normalizeListResult(result)
        const normalizedItems = parsed.items.map((item) => normalizeAppointmentItem(item))
        const merged = append ? listRef.current.concat(normalizedItems) : normalizedItems

        listRef.current = merged
        setAppointments(merged)
        setPage(targetPage)
        setHasMore(parsed.total !== null ? merged.length < parsed.total : normalizedItems.length >= PAGE_SIZE)
      } catch (error) {
        const message = error instanceof Error ? error.message : '获取预约列表失败'
        Taro.showToast({
          title: message,
          icon: 'none'
        })
      } finally {
        loadingRef.current = false
        setLoading(false)
        setInitLoaded(true)
        if (stopPullDown) {
          Taro.stopPullDownRefresh()
        }
      }
    },
    [activeFilter.apiStatus]
  )

  useEffect(() => {
    listRef.current = []
    setAppointments([])
    setPage(1)
    setHasMore(true)
    setInitLoaded(false)
    void fetchAppointments(1, false)
  }, [fetchAppointments])

  usePullDownRefresh(() => {
    void fetchAppointments(1, false, true)
  })

  useReachBottom(() => {
    if (hasMore && !loading) {
      void fetchAppointments(page + 1, true)
    }
  })

  const handleCardClick = useCallback((id: string) => {
    Taro.navigateTo({
      url: `/pages/appointment/detail?id=${id}`
    })
  }, [])

  return (
    <View className='appointment-list-page'>
      <View className='appointment-list-page__tabs'>
        {STATUS_TABS.map((tab) => (
          <View
            key={tab.key}
            className={`appointment-list-page__tab-item ${activeTab === tab.key ? 'is-active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </View>
        ))}
      </View>

      <View className='appointment-list-page__list'>
        {appointments.map((item) => (
          <AppointmentCard key={item.id} appointment={item} onClick={handleCardClick} />
        ))}
      </View>

      {!loading && initLoaded && appointments.length === 0 ? (
        <View className='appointment-list-page__empty'>暂无预约记录</View>
      ) : null}

      {loading ? <Text className='appointment-list-page__status'>加载中...</Text> : null}
      {!loading && appointments.length > 0 && !hasMore ? (
        <Text className='appointment-list-page__status'>已加载全部预约</Text>
      ) : null}
    </View>
  )
}
