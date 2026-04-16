import { defineConfig } from '@tarojs/cli'

import devConfig from './dev'
import prodConfig from './prod'

const appId = process.env.WEAPP_APPID || ''
const apiBaseUrl = process.env.TARO_APP_API_BASE_URL || 'http://localhost:3000/api'

export default defineConfig(async (merge) => {
  const baseConfig = {
    projectName: 'psy-booking-miniprogram',
    date: '2026-04-15',
    designWidth: 750,
    deviceRatio: {
      640: 2.34 / 2,
      750: 1,
      828: 1.81 / 2
    },
    sourceRoot: 'src',
    outputRoot: 'dist',
    plugins: ['@tarojs/plugin-framework-react'],
    defineConstants: {
      'process.env.WEAPP_APPID': JSON.stringify(appId),
      'process.env.TARO_APP_API_BASE_URL': JSON.stringify(apiBaseUrl)
    },
    framework: 'react',
    compiler: 'webpack5',
    mini: {
      appid: appId,
      postcss: {
        pxtransform: {
          enable: true,
          config: {}
        },
        url: {
          enable: true,
          config: {
            limit: 1024
          }
        },
        cssModules: {
          enable: false,
          config: {
            namingPattern: 'module',
            generateScopedName: '[name]__[local]___[hash:base64:5]'
          }
        }
      }
    },
    h5: {
      publicPath: '/',
      staticDirectory: 'static',
      postcss: {
        autoprefixer: {
          enable: true,
          config: {}
        },
        cssModules: {
          enable: false,
          config: {
            namingPattern: 'module',
            generateScopedName: '[name]__[local]___[hash:base64:5]'
          }
        }
      }
    }
  }

  if (process.env.NODE_ENV === 'development') {
    return merge({}, baseConfig, devConfig)
  }

  return merge({}, baseConfig, prodConfig)
})
