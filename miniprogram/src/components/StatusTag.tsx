import { Text } from '@tarojs/components'

export interface StatusTagProps {
  status: string
  size?: 'small' | 'large'
}

interface StatusMeta {
  label: string
  color: string
  backgroundColor: string
  borderColor: string
}

const STATUS_ALIAS: Record<string, string> = {
  PENDING: 'PENDING',
  '待确认': 'PENDING',
  CONFIRMED: 'CONFIRMED',
  '已确认': 'CONFIRMED',
  COMPLETED: 'COMPLETED',
  '已完成': 'COMPLETED',
  CANCELLED: 'CANCELLED',
  CANCELED: 'CANCELLED',
  '已取消': 'CANCELLED'
}

const STATUS_META_MAP: Record<string, StatusMeta> = {
  PENDING: {
    label: '待确认',
    color: '#D97706',
    backgroundColor: '#FFF4DE',
    borderColor: '#FDD58A'
  },
  CONFIRMED: {
    label: '已确认',
    color: '#2563EB',
    backgroundColor: '#EAF1FF',
    borderColor: '#BFD3FF'
  },
  COMPLETED: {
    label: '已完成',
    color: '#0E9F6E',
    backgroundColor: '#E7F8F1',
    borderColor: '#A8E3CC'
  },
  CANCELLED: {
    label: '已取消',
    color: '#6B7280',
    backgroundColor: '#F2F4F7',
    borderColor: '#D5DAE1'
  }
}

export function normalizeStatusKey(status: string): string {
  const trimmed = `${status || ''}`.trim()
  if (!trimmed) {
    return 'UNKNOWN'
  }
  return STATUS_ALIAS[trimmed.toUpperCase()] || STATUS_ALIAS[trimmed] || trimmed.toUpperCase()
}

export function getStatusMeta(status: string): StatusMeta {
  const key = normalizeStatusKey(status)
  return (
    STATUS_META_MAP[key] || {
      label: status || '未知状态',
      color: '#92400E',
      backgroundColor: '#FFF7ED',
      borderColor: '#FED7AA'
    }
  )
}

export default function StatusTag({ status, size = 'small' }: StatusTagProps) {
  const meta = getStatusMeta(status)
  const sizeStyle =
    size === 'large'
      ? {
          padding: '10rpx 28rpx',
          fontSize: '26rpx',
          borderRadius: '30rpx'
        }
      : {
          padding: '6rpx 16rpx',
          fontSize: '22rpx',
          borderRadius: '20rpx'
        }

  return (
    <Text
      style={{
        display: 'inline-block',
        lineHeight: '1.4',
        fontWeight: 600,
        color: meta.color,
        backgroundColor: meta.backgroundColor,
        border: `2rpx solid ${meta.borderColor}`,
        ...sizeStyle
      }}
    >
      {meta.label}
    </Text>
  )
}
