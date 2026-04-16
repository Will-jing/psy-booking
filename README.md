# 心悦咨询 — 心理预约咨询平台

心悦咨询是一套面向心理咨询机构的预约管理平台，提供来访者预约、咨询师排班、咨询室管理、账单支付与话术模板管理能力。项目包含 Web 管理后台与微信小程序端，支持从排班到支付的完整咨询服务闭环。

## 功能特性

- 来访者微信登录与账号体系（管理员 / 咨询师 / 来访者）
- 咨询师档案管理与状态维护
- 排班管理（单条与批量创建、冲突校验）
- 预约全流程管理（创建、确认、完成、取消）
- 咨询室与可用性查询
- 账单管理（查询、统计、收款）
- 咨询话术库（分类、模板、节点树）
- Web 管理后台 + 微信小程序双端协同

## 技术栈

- 前端（Web）：Next.js（App Router）+ React + TypeScript + Tailwind CSS
- 后端：Next.js Route Handlers（`src/app/api`）
- 数据库：PostgreSQL（推荐 Supabase）+ Prisma ORM
- 鉴权：JWT（支持 Cookie / Bearer Token）
- 小程序：Taro 4.x + React
- 测试：Vitest

## 项目结构

```text
psy-booking/
├── src/
│   ├── app/                 # Next.js 页面与 API 路由
│   │   └── api/             # 业务接口（认证、预约、排班、账单等）
│   ├── components/          # 后台页面组件
│   ├── lib/                 # 鉴权、数据库、响应封装等基础能力
│   └── types/               # 共享类型定义
├── prisma/
│   ├── schema.prisma        # 数据模型
│   └── seed.ts              # 种子数据
├── miniprogram/             # 微信小程序（Taro）
└── docs/                    # 项目文档（部署/API 参考）
```

## 快速开始

```bash
# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
# 编辑 .env 填入数据库连接等

# 数据库迁移
npx prisma migrate dev

# 种子数据
npx prisma db seed

# 启动开发服务器
npm run dev
```

## 小程序开发说明

1. 进入小程序工程目录：`miniprogram/`
2. 安装依赖并启动微信小程序开发模式（Taro weapp）
3. 在 `miniprogram/config/dev.ts` 中配置 API 基础地址（对应后端 `http://localhost:3000/api`）
4. 使用微信开发者工具打开 `miniprogram` 编译产物目录进行预览与调试
5. 发布前在 `miniprogram/config/prod.ts` 替换生产环境 API 域名

## API 接口概览

按模块划分的核心接口如下（完整列表见 `docs/api-reference.md`）：

- 认证模块：`/api/auth/login`、`/api/auth/wechat`、`/api/auth/me`、`/api/auth/logout`
- 咨询师模块：`/api/counselors`、`/api/counselors/:id`
- 排班模块：`/api/schedules`、`/api/schedules/batch`、`/api/schedules/:id`
- 预约模块：`/api/appointments`、`/api/appointments/:id`、`/api/appointments/:id/confirm|complete|cancel`
- 咨询室模块：`/api/rooms`、`/api/rooms/:id`、`/api/rooms/availability`
- 账单模块：`/api/bills`、`/api/bills/:id`、`/api/bills/:id/pay`、`/api/bills/stats`
- 话术模块：`/api/scripts/categories*`、`/api/scripts/templates*`、`/api/scripts/nodes/:id`

## 环境变量说明

| 变量名 | 必填 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 是 | Prisma 主数据库连接字符串 |
| `DIRECT_URL` | 建议 | Prisma 直连数据库地址（迁移场景推荐） |
| `JWT_SECRET` | 是 | JWT 签名密钥，建议 32 位以上随机字符串 |
| `WECHAT_APPID` | 小程序登录必填 | 微信小程序 AppID |
| `WECHAT_SECRET` | 小程序登录必填 | 微信小程序 AppSecret |
| `NEXT_PUBLIC_API_URL` | 是 | 前端 API 访问地址（本地默认 `http://localhost:3000`） |
| `NODE_ENV` | 是 | 运行环境（`development` / `production`） |

## 部署指南（简要）

- 推荐部署：前端与 API 部署到 Vercel，数据库使用 Supabase PostgreSQL
- 上线前确保已配置全部生产环境变量，并执行数据库迁移与种子初始化
- 小程序发布前需在微信公众平台完成服务器域名配置
- 详细步骤请查看：`docs/deployment.md`

## License

MIT
