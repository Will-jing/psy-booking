import Taro, { useRouter } from '@tarojs/taro'
import { Image, Text, View } from '@tarojs/components'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { CounselorItem, getCounselorDetail } from '../../api/counselors'
import { getSchedules, ScheduleSlot } from '../../api/schedules'
import TimeSlotPicker, { DateOption } from '../../components/TimeSlotPicker'
import { requireLogin } from '../../utils/auth'

import './detail.scss'

interface CounselorDetailData {
  id: string
  name: string
  avatar: string
  title: string
  intro: string
  specialty: string[]
  pricePerSession: number
}

function formatDateValue(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function buildRecentDates(): DateOption[] {
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  const today = new Date()
  const dates: DateOption[] = []

  for (let i = 0; i < 7; i += 1) {
    const current = new Date(today)
    current.setDate(today.getDate() + i)
    const fullDate = formatDateValue(current)
    const month = current.getMonth() + 1
    const day = current.getDate()
    let label = `${month}/${day}`
    if (i === 0) {
      label = '今天'
    } else if (i === 1) {
      label = '明天'
    }
    dates.push({
      key: fullDate,
      label,
      weekday: weekdays[current.getDay()],
      fullDate
    })
  }

  return dates
}

function parseSpecialty(item: CounselorItem): string[] {
  const raw = item.specialty ?? item.tags ?? item.tagList
  if (Array.isArray(raw)) {
    return raw.map((value) => `${value}`).filter((value) => Boolean(value))
  }

  if (typeof raw === 'string') {
    return raw
      .split(/[、,，]/)
      .map((value) => value.trim())
      .filter((value) => Boolean(value))
  }

  return []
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

function normalizeCounselor(item: CounselorItem): CounselorDetailData {
  return {
    id: item.id,
    name: item.name,
    avatar:
      typeof item.avatar === 'string' && item.avatar
        ? item.avatar
        : 'https://dummyimage.com/500x300/ffd8ca/996f5f.png&text=%E5%BF%83%E7%90%86%E5%92%A8%E8%AF%A2',
    title: typeof item.title === 'string' && item.title ? item.title : '心理咨询师',
    intro:
      typeof item.intro === 'string' && item.intro
        ? item.intro
        : '专注来访者长期心理成长，擅长在稳定关系中探索模式、释放压力与重建力量。',
    specialty: parseSpecialty(item),
    pricePerSession: parsePrice(item)
  }
}

function isSameDate(startTime: string, date: string): boolean {
  if (!startTime || !date) {
    return false
  }

  if (startTime.startsWith(date)) {
    return true
  }

  const parsed = new Date(startTime)
  if (Number.isNaN(parsed.getTime())) {
    return false
  }

  return formatDateValue(parsed) === date
}

export default function CounselorDetailPage() {
  const router = useRouter()
  const counselorId = router.params.id || router.params.counselorId || ''
  const dateOptions = useMemo(() => buildRecentDates(), [])

  const [selectedDate, setSelectedDate] = useState(dateOptions[0]?.fullDate || '')
  const [selectedSlot, setSelectedSlot] = useState<ScheduleSlot | null>(null)
  const [counselor, setCounselor] = useState<CounselorDetailData | null>(null)
  const [slots, setSlots] = useState<ScheduleSlot[]>([])
  const [loading, setLoading] = useState(false)

  const selectedSlotId = selectedSlot?.id

  useEffect(() => {
    if (!counselorId) {
      Taro.showToast({
        title: '咨询师信息不存在',
        icon: 'none'
      })
      return
    }

    const loadCounselor = async () => {
      try {
        const detail = await getCounselorDetail(counselorId)
        setCounselor(normalizeCounselor(detail))
      } catch (error) {
        const message = error instanceof Error ? error.message : '获取咨询师详情失败'
        Taro.showToast({
          title: message,
          icon: 'none'
        })
      }
    }

    void loadCounselor()
  }, [counselorId])

  const loadSchedules = useCallback(async () => {
    if (!counselorId || !selectedDate) {
      return
    }

    setLoading(true)
    setSelectedSlot(null)

    try {
      const list = await getSchedules(counselorId, selectedDate, selectedDate)
      const dailySlots = list.filter((item) => isSameDate(item.startTime, selectedDate))
      setSlots(dailySlots)
    } catch (error) {
      const message = error instanceof Error ? error.message : '获取时段失败'
      Taro.showToast({
        title: message,
        icon: 'none'
      })
      setSlots([])
    } finally {
      setLoading(false)
    }
  }, [counselorId, selectedDate])

  useEffect(() => {
    void loadSchedules()
  }, [loadSchedules])

  const handleBook = useCallback(async () => {
    if (!counselor || !selectedSlot) {
      return
    }

    try {
      await requireLogin()
      const encodedStartTime = encodeURIComponent(selectedSlot.startTime)
      const encodedEndTime = encodeURIComponent(selectedSlot.endTime)
      const encodedName = encodeURIComponent(counselor.name)
      const url =
        `/pages/appointment/confirm?counselorId=${counselor.id}` +
        `&scheduleId=${selectedSlot.id}` +
        `&date=${selectedDate}` +
        `&startTime=${encodedStartTime}` +
        `&endTime=${encodedEndTime}` +
        `&counselorName=${encodedName}` +
        `&pricePerSession=${counselor.pricePerSession}`

      Taro.navigateTo({ url })
    } catch (error) {
      const message = error instanceof Error ? error.message : '登录失败，请稍后重试'
      Taro.showToast({
        title: message,
        icon: 'none'
      })
    }
  }, [counselor, selectedDate, selectedSlot])

  const priceYuan = counselor ? counselor.pricePerSession / 100 : 0
  const showPrice = Number.isInteger(priceYuan) ? `${priceYuan}` : priceYuan.toFixed(2)

  return (
    <View className='counselor-detail-page'>
      <View className='counselor-detail-page__banner'>
        <Image className='counselor-detail-page__cover' src={counselor?.avatar || ''} mode='aspectFill' />
        <View className='counselor-detail-page__mask' />
        <View className='counselor-detail-page__head'>
          <Image className='counselor-detail-page__avatar' src={counselor?.avatar || ''} mode='aspectFill' />
          <View className='counselor-detail-page__basic'>
            <Text className='counselor-detail-page__name'>{counselor?.name || '加载中...'}</Text>
            <Text className='counselor-detail-page__title'>{counselor?.title || ''}</Text>
            <Text className='counselor-detail-page__price'>¥{showPrice}/次</Text>
          </View>
        </View>
      </View>

      <View className='counselor-detail-page__card'>
        <Text className='counselor-detail-page__section-title'>擅长方向</Text>
        <View className='counselor-detail-page__tags'>
          {(counselor?.specialty || ['综合咨询']).map((item) => (
            <Text key={item} className='counselor-detail-page__tag'>
              {item}
            </Text>
          ))}
        </View>
      </View>

      <View className='counselor-detail-page__card'>
        <Text className='counselor-detail-page__section-title'>咨询师简介</Text>
        <Text className='counselor-detail-page__intro'>{counselor?.intro || ''}</Text>
      </View>

      <View className='counselor-detail-page__card'>
        <Text className='counselor-detail-page__section-title'>选择可预约时段</Text>
        <TimeSlotPicker
          dates={dateOptions}
          selectedDate={selectedDate}
          slots={slots}
          selectedSlotId={selectedSlotId}
          onDateChange={(date) => setSelectedDate(date)}
          onSlotChange={(slot) => setSelectedSlot(slot)}
        />
        {loading ? <Text className='counselor-detail-page__loading'>时段加载中...</Text> : null}
      </View>

      <View
        className={`counselor-detail-page__book-btn ${selectedSlot ? 'is-active' : 'is-disabled'}`}
        onClick={() => {
          if (selectedSlot) {
            void handleBook()
          }
        }}
      >
        立即预约
      </View>
    </View>
  )
}
