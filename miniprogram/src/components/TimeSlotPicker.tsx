import { ScrollView, Text, View } from '@tarojs/components'

export interface DateOption {
  key: string
  label: string
  weekday: string
  fullDate: string
}

export interface TimeSlot {
  id: string
  startTime: string
  endTime: string
  status?: string
}

interface TimeSlotPickerProps {
  dates: DateOption[]
  selectedDate: string
  slots: TimeSlot[]
  selectedSlotId?: string
  onDateChange: (date: string) => void
  onSlotChange: (slot: TimeSlot) => void
}

function formatTime(raw: string): string {
  const timePart = raw.includes('T') ? raw.slice(11, 16) : raw.slice(0, 5)
  const isTimeLike = /^\d{2}:\d{2}$/.test(timePart)
  if (isTimeLike) {
    return timePart
  }

  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) {
    return '--:--'
  }

  const hh = `${parsed.getHours()}`.padStart(2, '0')
  const mm = `${parsed.getMinutes()}`.padStart(2, '0')
  return `${hh}:${mm}`
}

function isUnavailable(status?: string): boolean {
  if (!status) {
    return false
  }

  const normalized = status.toLowerCase()
  return !['available', 'free', 'open'].includes(normalized)
}

export default function TimeSlotPicker({
  dates,
  selectedDate,
  slots,
  selectedSlotId,
  onDateChange,
  onSlotChange
}: TimeSlotPickerProps) {
  return (
    <View className='time-slot-picker'>
      <ScrollView className='time-slot-picker__date-scroll' scrollX enhanced showScrollbar={false}>
        <View className='time-slot-picker__date-list'>
          {dates.map((item) => {
            const active = item.fullDate === selectedDate
            return (
              <View
                key={item.key}
                className={`time-slot-picker__date-item ${active ? 'is-active' : ''}`}
                onClick={() => onDateChange(item.fullDate)}
              >
                <Text className='time-slot-picker__date-label'>{item.label}</Text>
                <Text className='time-slot-picker__weekday'>{item.weekday}</Text>
              </View>
            )
          })}
        </View>
      </ScrollView>

      <View className='time-slot-picker__slot-grid'>
        {slots.length > 0 ? (
          slots.map((slot) => {
            const disabled = isUnavailable(slot.status)
            const active = !disabled && slot.id === selectedSlotId
            const timeText = `${formatTime(slot.startTime)} - ${formatTime(slot.endTime)}`
            return (
              <View
                key={slot.id}
                className={`time-slot-picker__slot-item ${disabled ? 'is-disabled' : ''} ${active ? 'is-active' : ''}`}
                onClick={() => {
                  if (!disabled) {
                    onSlotChange(slot)
                  }
                }}
              >
                <Text className='time-slot-picker__slot-text'>{timeText}</Text>
              </View>
            )
          })
        ) : (
          <Text className='time-slot-picker__empty'>该日期暂无可预约时段</Text>
        )}
      </View>
    </View>
  )
}
