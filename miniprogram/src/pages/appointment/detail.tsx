import Taro, { useRouter } from '@tarojs/taro'
import { Image, Text, View } from '@tarojs/components'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { cancelAppointment, getAppointmentDetail } from '../../api/appointments'
import StatusTag, { getStatusMeta, normalizeStatusKey } from '../../components/StatusTag'
import { requireLogin } from '../../utils/auth'

import './detail.scss'

interface AppointmentDetailData {
  id: string
  status: string
  counselorName: string
  counselorAvatar: string
  counselorTitle: string
  dateText: string
  timeText: string
  durationText: string
  roomName: string
  amount: number
  paymentStatusLabel: string
  note: string
  cancelReason: string
}

interface EditableModalResult extends Taro.showModal.SuccessCallbackResult {
  content?: string
}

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

function formatAmount(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0
  const yuan = safeAmount / 100
  return Number.isInteger(yuan) ? `${yuan}` : yuan.toFixed(2)
}

function getPaymentStatusLabel(status: string): string {
  const normalized = status.toUpperCase()
  if (normalized === 'PAID') {
    return '已支付'
  }
  if (normalized === 'REFUNDED') {
    return '已退款'
  }
  return '待支付'
}

function normalizeDetail(data: unknown): AppointmentDetailData {
  const record = asRecord(data)
  const counselor = asRecord(record.counselor)
  const counselorUser = asRecord(counselor.user)
  const schedule = asRecord(record.schedule)
  const room = asRecord(record.room)
  const bill = asRecord(record.bill)

  const appointmentAt = toDate(record.appointmentTime ?? record.appointment_time)
  const scheduleDate = toDate(schedule.date)
  const scheduleStart = toDate(schedule.startTime ?? record.startTime)
  const scheduleEnd = toDate(schedule.endTime ?? record.endTime)
  const scheduleStartText = extractTime(schedule.startTime ?? record.startTime)
  const scheduleEndText = extractTime(schedule.endTime ?? record.endTime)
  const duration = asNumber(record.duration) || 50
  const start = scheduleStart || appointmentAt
  const end =
    scheduleEnd ||
    (start
      ? new Date(start.getTime() + duration * 60 * 1000)
      : null)

  const note = asString(record.notes) || asString(record.note)
  const cancelReason = asString(record.cancelReason) || asString(record.cancel_reason)
  const dateSource = scheduleDate || appointmentAt

  return {
    id: asString(record.id),
    status: asString(record.status) || 'PENDING',
    counselorName: asString(counselorUser.name) || asString(counselor.name) || '心理咨询师',
    counselorAvatar:
      asString(counselorUser.avatar) ||
      asString(counselor.avatar) ||
      'https://dummyimage.com/160x160/ffe3d6/9b6f5b.png&text=%E5%BF%83',
    counselorTitle: asString(counselor.title) || '心理咨询师',
    dateText: dateSource ? formatDate(dateSource) : '--',
    timeText:
      scheduleStartText && scheduleEndText
        ? `${scheduleStartText} - ${scheduleEndText}`
        : start && end
          ? `${formatTime(start)} - ${formatTime(end)}`
          : '--:--',
    durationText: `${duration} 分钟`,
    roomName: asString(room.name) || asString(record.roomName) || '未分配',
    amount: asNumber(bill.amount) || asNumber(record.amount),
    paymentStatusLabel: getPaymentStatusLabel(asString(bill.status) || asString(record.paymentStatus)),
    note: note || '无',
    cancelReason: cancelReason || '无'
  }
}

export default function AppointmentDetailPage() {
  const router = useRouter()
  const appointmentId = router.params.id || ''

  const [detail, setDetail] = useState<AppointmentDetailData | null>(null)
  const [loading, setLoading] = useState(false)
  const [canceling, setCanceling] = useState(false)

  const loadDetail = useCallback(async () => {
    if (!appointmentId) {
      Taro.showToast({
        title: '缺少预约ID',
        icon: 'none'
      })
      return
    }

    setLoading(true)
    try {
      await requireLogin()
      const result = await getAppointmentDetail(appointmentId)
      setDetail(normalizeDetail(result))
    } catch (error) {
      const message = error instanceof Error ? error.message : '获取预约详情失败'
      Taro.showToast({
        title: message,
        icon: 'none'
      })
    } finally {
      setLoading(false)
    }
  }, [appointmentId])

  useEffect(() => {
    void loadDetail()
  }, [loadDetail])

  const canCancel = useMemo(() => {
    if (!detail) {
      return false
    }
    const key = normalizeStatusKey(detail.status)
    return key === 'PENDING' || key === 'CONFIRMED'
  }, [detail])

  const handleCancel = useCallback(async () => {
    if (!detail || canceling) {
      return
    }

    const confirmResult = await Taro.showModal({
      title: '取消预约',
      content: '取消后该时段将重新开放，是否继续？',
      confirmColor: '#FF8C69'
    })
    if (!confirmResult.confirm) {
      return
    }

    const inputResult = (await Taro.showModal({
      title: '填写取消原因',
      content: '请填写取消原因，便于后续安排',
      editable: true,
      placeholderText: '例如：临时有事，需要改期',
      confirmText: '提交',
      confirmColor: '#FF8C69'
    })) as EditableModalResult

    if (!inputResult.confirm) {
      return
    }

    const reason = `${inputResult.content || ''}`.trim()
    if (!reason) {
      Taro.showToast({
        title: '请输入取消原因',
        icon: 'none'
      })
      return
    }

    setCanceling(true)
    try {
      await cancelAppointment(detail.id, reason)
      Taro.showToast({
        title: '已取消预约',
        icon: 'success'
      })
      await loadDetail()
    } catch (error) {
      const message = error instanceof Error ? error.message : '取消预约失败'
      Taro.showToast({
        title: message,
        icon: 'none'
      })
    } finally {
      setCanceling(false)
    }
  }, [canceling, detail, loadDetail])

  const paymentClass = detail?.paymentStatusLabel === '已支付' ? 'is-paid' : ''
  const statusText = detail ? getStatusMeta(detail.status).label : '--'

  return (
    <View className='appointment-detail-page'>
      <View className='appointment-detail-page__section'>
        <Text className='appointment-detail-page__title'>预约状态</Text>
        <View className='appointment-detail-page__status-row'>
          <StatusTag status={detail?.status || ''} size='large' />
          <Text className='appointment-detail-page__status-text'>{statusText}</Text>
        </View>
      </View>

      <View className='appointment-detail-page__section'>
        <Text className='appointment-detail-page__title'>咨询师信息</Text>
        <View className='appointment-detail-page__counselor-card'>
          <Image className='appointment-detail-page__avatar' src={detail?.counselorAvatar || ''} mode='aspectFill' />
          <View className='appointment-detail-page__counselor-meta'>
            <Text className='appointment-detail-page__name'>{detail?.counselorName || '--'}</Text>
            <Text className='appointment-detail-page__subtitle'>{detail?.counselorTitle || '--'}</Text>
          </View>
        </View>
      </View>

      <View className='appointment-detail-page__section'>
        <Text className='appointment-detail-page__title'>预约信息</Text>
        <View className='appointment-detail-page__row'>
          <Text className='appointment-detail-page__label'>预约时间</Text>
          <Text className='appointment-detail-page__value'>
            {detail?.dateText || '--'} {detail?.timeText || '--:--'}
          </Text>
        </View>
        <View className='appointment-detail-page__row'>
          <Text className='appointment-detail-page__label'>时长</Text>
          <Text className='appointment-detail-page__value'>{detail?.durationText || '--'}</Text>
        </View>
        <View className='appointment-detail-page__row'>
          <Text className='appointment-detail-page__label'>咨询室</Text>
          <Text className='appointment-detail-page__value'>{detail?.roomName || '--'}</Text>
        </View>
      </View>

      <View className='appointment-detail-page__section'>
        <Text className='appointment-detail-page__title'>费用信息</Text>
        <View className='appointment-detail-page__row'>
          <Text className='appointment-detail-page__label'>咨询费用</Text>
          <Text className='appointment-detail-page__price'>¥{formatAmount(detail?.amount || 0)}</Text>
        </View>
        <View className='appointment-detail-page__row'>
          <Text className='appointment-detail-page__label'>支付状态</Text>
          <Text className={`appointment-detail-page__payment ${paymentClass}`}>{detail?.paymentStatusLabel || '--'}</Text>
        </View>
      </View>

      <View className='appointment-detail-page__section'>
        <Text className='appointment-detail-page__title'>备注</Text>
        <Text className='appointment-detail-page__note'>{loading ? '加载中...' : detail?.note || '无'}</Text>
        {normalizeStatusKey(detail?.status || '') === 'CANCELLED' ? (
          <Text className='appointment-detail-page__cancel-reason'>取消原因：{detail?.cancelReason || '无'}</Text>
        ) : null}
      </View>

      {canCancel ? (
        <View
          className={`appointment-detail-page__cancel-btn ${canceling ? 'is-disabled' : ''}`}
          onClick={() => {
            if (!canceling) {
              void handleCancel()
            }
          }}
        >
          {canceling ? '取消中...' : '取消预约'}
        </View>
      ) : null}
    </View>
  )
}
