import Taro, { usePullDownRefresh, useReachBottom } from '@tarojs/taro'
import { Input, ScrollView, Text, View } from '@tarojs/components'
import { useCallback, useEffect, useRef, useState } from 'react'

import { CounselorItem, getCounselors } from '../../api/counselors'
import CounselorCard, { CounselorCardData } from '../../components/CounselorCard'

import './index.scss'

const FILTER_TAGS = ['全部', '婚姻家庭', '情绪管理', '焦虑抑郁', '个人成长']
const PAGE_SIZE = 10

function toSpecialties(item: CounselorItem): string[] {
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

function toPrice(item: CounselorItem): number {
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

function normalizeCounselor(item: CounselorItem): CounselorCardData {
  return {
    id: item.id,
    name: item.name,
    avatar: typeof item.avatar === 'string' ? item.avatar : '',
    title: typeof item.title === 'string' ? item.title : '心理咨询师',
    specialty: toSpecialties(item),
    pricePerSession: toPrice(item)
  }
}

export default function IndexPage() {
  const loadingRef = useRef(false)
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [selectedTag, setSelectedTag] = useState('全部')
  const [counselors, setCounselors] = useState<CounselorCardData[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [isInitLoaded, setIsInitLoaded] = useState(false)

  const fetchCounselors = useCallback(
    async (targetPage: number, append: boolean, stopPullRefresh = false) => {
      if (loadingRef.current) {
        if (stopPullRefresh) {
          Taro.stopPullDownRefresh()
        }
        return
      }

      loadingRef.current = true
      setIsLoading(true)

      try {
        const result = await getCounselors({
          page: targetPage,
          pageSize: PAGE_SIZE,
          keyword: query || undefined,
          tags: selectedTag === '全部' ? undefined : [selectedTag]
        })
        const normalizedItems = result.items.map((item) => normalizeCounselor(item))
        const merged = append ? counselors.concat(normalizedItems) : normalizedItems
        const total = typeof result.total === 'number' ? result.total : merged.length

        setCounselors(merged)
        setPage(targetPage)
        setHasMore(merged.length < total)
      } catch (error) {
        const message = error instanceof Error ? error.message : '获取咨询师列表失败'
        Taro.showToast({
          title: message,
          icon: 'none'
        })
      } finally {
        loadingRef.current = false
        setIsLoading(false)
        setIsInitLoaded(true)
        if (stopPullRefresh) {
          Taro.stopPullDownRefresh()
        }
      }
    },
    [counselors, query, selectedTag]
  )

  useEffect(() => {
    void fetchCounselors(1, false)
  }, [fetchCounselors])

  usePullDownRefresh(() => {
    void fetchCounselors(1, false, true)
  })

  useReachBottom(() => {
    if (hasMore) {
      void fetchCounselors(page + 1, true)
    }
  })

  const handleSearch = useCallback(() => {
    setQuery(searchInput.trim())
  }, [searchInput])

  const handleTagSelect = useCallback((tag: string) => {
    setSelectedTag(tag)
  }, [])

  const handleCardClick = useCallback((counselorId: string) => {
    Taro.navigateTo({
      url: `/pages/counselor/detail?id=${counselorId}`
    })
  }, [])

  return (
    <View className='index-page'>
      <View className='index-page__search-box'>
        <Input
          className='index-page__search-input'
          type='text'
          value={searchInput}
          placeholder='搜索咨询师姓名/专长'
          confirmType='search'
          onInput={(event) => setSearchInput(event.detail.value)}
          onConfirm={handleSearch}
        />
        <View className='index-page__search-btn' onClick={handleSearch}>
          搜索
        </View>
      </View>

      <ScrollView className='index-page__tag-scroll' scrollX enhanced showScrollbar={false}>
        <View className='index-page__tag-list'>
          {FILTER_TAGS.map((tag) => {
            const active = selectedTag === tag
            return (
              <View
                key={tag}
                className={`index-page__tag-item ${active ? 'is-active' : ''}`}
                onClick={() => handleTagSelect(tag)}
              >
                {tag}
              </View>
            )
          })}
        </View>
      </ScrollView>

      <View className='index-page__list'>
        {counselors.map((item) => (
          <CounselorCard key={item.id} counselor={item} onClick={handleCardClick} />
        ))}
      </View>

      {!isLoading && isInitLoaded && counselors.length === 0 ? (
        <View className='index-page__empty'>暂无匹配咨询师，试试更换关键词或筛选标签</View>
      ) : null}

      {isLoading ? <Text className='index-page__status'>加载中...</Text> : null}
      {!isLoading && counselors.length > 0 && !hasMore ? (
        <Text className='index-page__status'>已加载全部咨询师</Text>
      ) : null}
    </View>
  )
}
