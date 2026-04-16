export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/counselor/detail',
    'pages/appointment/confirm',
    'pages/appointment/list',
    'pages/appointment/detail',
    'pages/profile/index'
  ],
  window: {
    navigationBarTitleText: '心悦咨询',
    navigationBarBackgroundColor: '#FF8C69',
    navigationBarTextStyle: 'white',
    backgroundColor: '#FFF4EE',
    backgroundTextStyle: 'light'
  },
  tabBar: {
    color: '#9A9A9A',
    selectedColor: '#FF8C69',
    backgroundColor: '#FFFFFF',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '首页'
      },
      {
        pagePath: 'pages/appointment/list',
        text: '我的预约'
      },
      {
        pagePath: 'pages/profile/index',
        text: '个人中心'
      }
    ]
  }
})
