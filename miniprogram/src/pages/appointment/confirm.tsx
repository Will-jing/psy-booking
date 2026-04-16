import Taro, { useRouter } from '@tarojs/taro'
import { Input, Text, View } from '@tarojs/components'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { createAppointment } from '../../api/appointments'
import { getMe } from '../../api/auth'
import { CounselorItem, getCounselorDetail } from '../../api/counselors'

import './confirm.scss'

interface CounselorSummary {
  id: string
  name: string
  title: string
  pricePerSession: number
}

function parsePrice(item: CounselorItem): number {
  const raw = item.pricePerSession ?? item.price_per_session ?? item.price ?? 0
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw
  }

  if (typeof raw === 'string') {
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : 0
  }

  return 0
}

function toCounselorSummary(item: CounselorItem): CounselorSummary {
  return {
    id: item.id,
    name: item.name,
    title: typeof item.title === 'string' && item.title ? item.title : '心理咨询师',
    pricePerSession: parsePrice(item)
  }
}

function normalizeTime(raw: string): string {
  const decoded = decodeURIComponent(raw || '')
  const timePart = decoded.includes('T') ? decoded.slice(11, 16) : decoded.slice(0, 5)
  if (/^\d{2}:\d{2}$/.test(timePart)) {
    return timePart
  }

  const parsed = new Date(decoded)
  if (Number.isNaN(parsed.getTime())) {
    return '--:--'
  }

  const hh = `${parsed.getHours()}`.padStart(2, '0')
  const mm = `${parsed.getMinutes()}`.padStart(2, '0')
  return `${hh}:${mm}`
}

export default function AppointmentConfirmPage() {
  const router = useRouter()
  const counselorId = router.params.counselorId || ''
  const scheduleId = router.params.scheduleId || ''
  const date = router.params.date || ''
  const startTime = router.params.startTime || ''
  const endTime = router.params.endTime || ''
  const fallbackName = decodeURIComponent(router.params.counselorName || '')
  const fallbackPrice = Number(router.params.pricePerSession || 0)

  const [counselor, setCounselor] = useState<CounselorSummary | null>(null)
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const displayTime = useMemo(() => `${normalizeTime(startTime)} - ${normalizeTime(endTime)}`, [endTime, startTime])
  const showPrice = useMemo(() => {
    const price = counselor?.pricePerSession ?? fallbackPrice
    const amount = price / 100
    return Number.isInteger(amount) ? `${amount}` : amount.toFixed(2)
  }, [counselor?.pricePerSession, fallbackPrice])

  useEffect(() => {
    if (!counselorId || !scheduleId) {
      Taro.showToast({
        title: '预约信息不完整',
        icon: 'none'
      })
      return
    }

    const init = async () => {
      try {
        const [detail, me] = await Promise.all([getCounselorDetail(counselorId), getMe()])
        setCounselor(toCounselorSummary(detail))
        setContactName(typeof me.nickname === 'string' && me.nickname ? me.nickname : '微信用户')
        setContactPhone(typeof me.phone === 'string' ? me.phone : '')
      } catch (error) {
        console.error('预约确认页初始化失败', error)
        if (!counselor) {
          setCounselor({
            id: counselorId,
            name: fallbackName || '心理咨询师',
            title: '心理咨询师',
            pricePerSession: fallbackPrice
          })
        }
        if (!contactName) {
          setContactName('微信用户')
        }
      }
    }

    void init()
  }, [contactName, counselor, counselorId, fallbackName, fallbackPrice, scheduleId])

  const handleSubmit = useCallback(async () => {
    if (!counselorId || !scheduleId) {
      Taro.showToast({
        title: '预约参数缺失',
        icon: 'none'
      })
      return
    }

    if (!contactName.trim()) {
      Taro.showToast({
        title: '请填写联系人',
        icon: 'none'
      })
      return
    }

    if (!contactPhone.trim()) {
      Taro.showToast({
        title: '请填写联系电话',
        icon: 'none'
      })
      return
    }

    setSubmitting(true)
    try {
      const result = await createAppointment({
        counselorId,
        scheduleId,
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        note: note.trim() || undefined
      })

      Taro.showToast({
        title: '预约成功',
        icon: 'success'
      })

      const id = typeof result.id === 'string' ? result.id : ''
      if (id) {
        Taro.redirectTo({
          url: `/pages/appointment/detail?id=${id}`
        })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '预约失败'
      const isConflict = /冲突|conflict|已被预约|已预约|occupied/i.test(message)
      Taro.showToast({
        title: isConflict ? '该时段已被预约' : message,
        icon: 'none'
      })
    } finally {
      setSubmitting(false)
    }
  }, [contactName, contactPhone, counselorId, note, scheduleId])

  return (
    <View className='appointment-confirm-page'>
      <View className='appointment-confirm-page__card'>
        <Text className='appointment-confirm-page__title'>预约信息确认</Text>
        <View className='appointment-confirm-page__row'>
          <Text className='appointment-confirm-page__label'>咨询师</Text>
          <Text className='appointment-confirm-page__value'>{counselor?.name || fallbackName || '心理咨询师'}</Text>
        </View>
        <View className='appointment-confirm-page__row'>
          <Text className='appointment-confirm-page__label'>职称</Text>
          <Text className='appointment-confirm-page__value'>{counselor?.title || '心理咨询师'}</Text>
        </View>
        <View className='appointment-confirm-page__row'>
          <Text className='appointment-confirm-page__label'>日期</Text>
          <Text className='appointment-confirm-page__value'>{date}</Text>
        </View>
        <View className='appointment-confirm-page__row'>
          <Text className='appointment-confirm-page__label'>时段</Text>
          <Text className='appointment-confirm-page__value'>{displayTime}</Text>
        </View>
        <View className='appointment-confirm-page__row'>
          <Text className='appointment-confirm-page__label'>费用</Text>
          <Text className='appointment-confirm-page__value price'>¥{showPrice}/次</Text>
        </View>
      </View>

      <View className='appointment-confirm-page__card'>
        <Text className='appointment-confirm-page__title'>联系信息</Text>
        <View className='appointment-confirm-page__input-row'>
          <Text className='appointment-confirm-page__input-label'>联系人</Text>
          <Input
            className='appointment-confirm-page__input'
            value={contactName}
            placeholder='请输入联系人姓名'
            onInput={(event) => setContactName(event.detail.value)}
          />
        </View>
        <View className='appointment-confirm-page__input-row'>
          <Text className='appointment-confirm-page__input-label'>联系电话</Text>
          <Input
            className='appointment-confirm-page__input'
            type='number'
            maxlength={11}
            value={contactPhone}
            placeholder='请输入手机号'
            onInput={(event) => setContactPhone(event.detail.value)}
          />
        </View>
        <View className='appointment-confirm-page__input-row'>
          <Text className='appointment-confirm-page__input-label'>备注</Text>
          <Input
            className='appointment-confirm-page__input'
            value={note}
            placeholder='可选填写补充说明'
            onInput={(event) => setNote(event.detail.value)}
          />
        </View>
      </View>

      <View
        className={`appointment-confirm-page__submit ${submitting ? 'is-disabled' : ''}`}
        onClick={() => {
          if (!submitting) {
            void handleSubmit()
          }
        }}
      >
        {submitting ? '提交中...' : '确认预约'}
      </View>
    </View>
  )
}
