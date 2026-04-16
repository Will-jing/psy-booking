import { Image, Text, View } from '@tarojs/components'

import StatusTag from './StatusTag'

export interface AppointmentCardData {
  id: string
  counselorName: string
  counselorAvatar?: string
  dateText: string
  timeText: string
  status: string
  fee: number
}

interface AppointmentCardProps {
  appointment: AppointmentCardData
  onClick?: (id: string) => void
}

function formatAmount(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0
  const yuan = safeAmount / 100
  return Number.isInteger(yuan) ? `${yuan}` : yuan.toFixed(2)
}

export default function AppointmentCard({ appointment, onClick }: AppointmentCardProps) {
  const avatar = appointment.counselorAvatar || 'https://dummyimage.com/120x120/ffe3d6/9b6f5b.png&text=%E5%BF%83'

  return (
    <View className='appointment-card' onClick={() => onClick?.(appointment.id)}>
      <Image className='appointment-card__avatar' src={avatar} mode='aspectFill' />
      <View className='appointment-card__content'>
        <View className='appointment-card__header'>
          <Text className='appointment-card__name'>{appointment.counselorName}</Text>
          <StatusTag status={appointment.status} />
        </View>
        <Text className='appointment-card__datetime'>
          {appointment.dateText} {appointment.timeText}
        </Text>
        <Text className='appointment-card__fee'>费用：¥{formatAmount(appointment.fee)}</Text>
      </View>
    </View>
  )
}
