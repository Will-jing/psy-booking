import { Image, Text, View } from '@tarojs/components'

export interface CounselorCardData {
  id: string
  name: string
  avatar?: string
  title?: string
  specialty?: string[] | string
  pricePerSession?: number
}

interface CounselorCardProps {
  counselor: CounselorCardData
  onClick?: (id: string) => void
}

function normalizeSpecialties(specialty?: string[] | string): string[] {
  if (!specialty) {
    return []
  }

  if (Array.isArray(specialty)) {
    return specialty.filter((item) => Boolean(item))
  }

  return specialty
    .split(/[、,，]/)
    .map((item) => item.trim())
    .filter((item) => Boolean(item))
}

function formatPrice(pricePerSession?: number): string {
  const price = typeof pricePerSession === 'number' && Number.isFinite(pricePerSession) ? pricePerSession : 0
  const amount = price / 100
  return Number.isInteger(amount) ? `${amount}` : amount.toFixed(2)
}

export default function CounselorCard({ counselor, onClick }: CounselorCardProps) {
  const specialties = normalizeSpecialties(counselor.specialty)
  const avatar = counselor.avatar || 'https://dummyimage.com/140x140/ffe3d6/9b6f5b.png&text=%E5%BF%83'

  return (
    <View className='counselor-card' onClick={() => onClick?.(counselor.id)}>
      <Image className='counselor-card__avatar' src={avatar} mode='aspectFill' />
      <View className='counselor-card__content'>
        <View className='counselor-card__header'>
          <Text className='counselor-card__name'>{counselor.name}</Text>
          <Text className='counselor-card__price'>¥{formatPrice(counselor.pricePerSession)}/次</Text>
        </View>
        <Text className='counselor-card__title'>{counselor.title || '心理咨询师'}</Text>
        <View className='counselor-card__tags'>
          {specialties.length > 0 ? (
            specialties.map((item) => (
              <Text key={item} className='counselor-card__tag'>
                {item}
              </Text>
            ))
          ) : (
            <Text className='counselor-card__tag'>综合咨询</Text>
          )}
        </View>
      </View>
    </View>
  )
}
