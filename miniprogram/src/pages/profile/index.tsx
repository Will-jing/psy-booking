import Taro, { useDidShow } from '@tarojs/taro'
import { Image, Text, View } from '@tarojs/components'
import { useCallback, useState } from 'react'

import { getMe } from '../../api/auth'
import { checkLogin, requireLogin } from '../../utils/auth'

import './index.scss'

const TOKEN_KEY = 'token'
const SERVICE_PHONE = '400-800-2026'
const DEFAULT_AVATAR = 'https://dummyimage.com/160x160/ffe3d6/9b6f5b.png&text=%E7%94%A8%E6%88%B7'

interface ProfileInfo {
  nickname: string
  avatar: string
}

export default function ProfilePage() {
  const [loading, setLoading] = useState(false)
  const [loggedIn, setLoggedIn] = useState(false)
  const [profile, setProfile] = useState<ProfileInfo>({
    nickname: '点击登录',
    avatar: DEFAULT_AVATAR
  })

  const refreshProfile = useCallback(async () => {
    if (!checkLogin()) {
      setLoggedIn(false)
      setProfile({
        nickname: '点击登录',
        avatar: DEFAULT_AVATAR
      })
      return
    }

    setLoading(true)
    try {
      const me = await getMe()
      setLoggedIn(true)
      setProfile({
        nickname: (typeof me.nickname === 'string' && me.nickname) || '微信用户',
        avatar: (typeof me.avatar === 'string' && me.avatar) || DEFAULT_AVATAR
      })
    } catch (error) {
      console.error('个人中心信息获取失败', error)
      Taro.removeStorageSync(TOKEN_KEY)
      setLoggedIn(false)
      setProfile({
        nickname: '点击登录',
        avatar: DEFAULT_AVATAR
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    void refreshProfile()
  })

  const handleLogin = useCallback(async () => {
    if (loggedIn || loading) {
      return
    }
    try {
      await requireLogin()
      await refreshProfile()
      Taro.showToast({
        title: '登录成功',
        icon: 'success'
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : '登录失败'
      Taro.showToast({
        title: message,
        icon: 'none'
      })
    }
  }, [loading, loggedIn, refreshProfile])

  const handleLogout = useCallback(async () => {
    if (!loggedIn) {
      return
    }

    const result = await Taro.showModal({
      title: '退出登录',
      content: '确认退出当前账号吗？',
      confirmColor: '#FF8C69'
    })
    if (!result.confirm) {
      return
    }

    Taro.removeStorageSync(TOKEN_KEY)
    setLoggedIn(false)
    setProfile({
      nickname: '点击登录',
      avatar: DEFAULT_AVATAR
    })
    Taro.showToast({
      title: '已退出登录',
      icon: 'none'
    })
  }, [loggedIn])

  return (
    <View className='profile-page'>
      <View className='profile-page__header' onClick={() => void handleLogin()}>
        <Image className='profile-page__avatar' src={profile.avatar} mode='aspectFill' />
        <View className='profile-page__header-content'>
          <Text className='profile-page__nickname'>{profile.nickname}</Text>
          <Text className='profile-page__sub'>
            {loading ? '正在加载...' : loggedIn ? '欢迎回来' : '点击登录后查看完整信息'}
          </Text>
        </View>
      </View>

      <View className='profile-page__menu'>
        <View
          className='profile-page__menu-item'
          onClick={() => {
            Taro.switchTab({
              url: '/pages/appointment/list'
            })
          }}
        >
          <Text className='profile-page__menu-label'>我的预约</Text>
          <Text className='profile-page__menu-value'>查看全部预约记录</Text>
        </View>

        <View
          className='profile-page__menu-item'
          onClick={() => {
            void Taro.makePhoneCall({
              phoneNumber: SERVICE_PHONE
            })
          }}
        >
          <Text className='profile-page__menu-label'>联系客服</Text>
          <Text className='profile-page__menu-value'>{SERVICE_PHONE}</Text>
        </View>

        <View
          className='profile-page__menu-item'
          onClick={() => {
            void Taro.showModal({
              title: '关于我们',
              content: '心悦咨询专注提供专业、温暖的心理咨询服务，陪伴每一次情绪修复与成长。',
              showCancel: false,
              confirmColor: '#FF8C69'
            })
          }}
        >
          <Text className='profile-page__menu-label'>关于我们</Text>
          <Text className='profile-page__menu-value'>了解心悦咨询</Text>
        </View>
      </View>

      {loggedIn ? (
        <View className='profile-page__logout' onClick={() => void handleLogout()}>
          退出登录
        </View>
      ) : null}
    </View>
  )
}
