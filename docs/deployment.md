# 部署文档

本文档覆盖「心悦咨询 — 心理预约咨询平台」的生产部署流程，包含 Web/API 部署、Supabase 数据库配置与微信小程序发布。

## 一、Vercel 部署步骤（图文步骤）

### 1) Fork / Push 到 GitHub

1. 将项目推送到你的 GitHub 仓库（建议使用独立仓库）。
2. 确认仓库包含以下关键目录：`src/`、`prisma/`、`miniprogram/`。
3. 推送后在 GitHub 仓库首页检查默认分支是否可正常浏览。

截图建议：
- 图 1：GitHub 仓库首页（可见分支与最新提交）

### 2) 在 Vercel 导入项目

1. 打开 Vercel 控制台，点击 **Add New Project**。
2. 选择 GitHub Provider 并授权仓库访问。
3. 选中本项目仓库，进入 Import 页面。
4. Framework Preset 选择 `Next.js`（通常会自动识别）。

截图建议：
- 图 2：Vercel 导入项目页（显示 Next.js 检测结果）

### 3) 配置环境变量

在 Vercel 的 **Project Settings > Environment Variables** 中配置以下变量：

- `DATABASE_URL`
- `DIRECT_URL`
- `JWT_SECRET`
- `WECHAT_APPID`
- `WECHAT_SECRET`
- `NEXT_PUBLIC_API_URL`
- `NODE_ENV=production`

说明：
- `NEXT_PUBLIC_API_URL` 推荐配置为线上站点地址（例如 `https://your-app.vercel.app`）。
- `JWT_SECRET` 建议使用 32+ 位随机字符串。

截图建议：
- 图 3：Vercel 环境变量配置页面

### 4) 自动部署

1. 首次导入后触发一次自动构建与部署。
2. 后续每次向主分支推送代码，Vercel 会自动触发新部署。
3. 部署完成后访问 Vercel 提供的域名验证首页与 API 健康性。

截图建议：
- 图 4：Vercel Deployments 列表（状态为 Ready）

## 二、Supabase 数据库配置

### 1) 创建 Supabase 项目

1. 登录 [Supabase](https://supabase.com/) 控制台。
2. 新建 Project，选择区域并设置数据库密码。
3. 等待数据库初始化完成。

### 2) 获取连接字符串

1. 进入 **Project Settings > Database**。
2. 找到 PostgreSQL 连接字符串（Connection String）。
3. 分别准备 Prisma 使用的 `DATABASE_URL` 与 `DIRECT_URL`。

### 3) 配置 `DATABASE_URL` 和 `DIRECT_URL`

建议使用如下格式：

```env
DATABASE_URL="postgresql://postgres:[password]@db.[ref].supabase.co:5432/postgres"
DIRECT_URL="postgresql://postgres:[password]@db.[ref].supabase.co:5432/postgres"
```

说明：
- `DATABASE_URL` 用于应用运行时查询。
- `DIRECT_URL` 用于迁移和直连场景，避免连接池限制导致迁移失败。

## 三、小程序发布流程

### 1) 微信公众平台注册小程序

1. 访问微信公众平台，注册小程序主体。
2. 完成主体认证（企业/个人按平台要求提交材料）。

### 2) 获取 AppID 和 AppSecret

1. 在小程序后台 **开发 > 开发管理** 中获取 `AppID`。
2. 在对应安全设置中生成并保存 `AppSecret`。
3. 将两者分别配置到服务端环境变量：`WECHAT_APPID`、`WECHAT_SECRET`。

### 3) 配置服务器域名

在小程序后台配置合法域名：

- request 合法域名：你的线上 API 域名（例如 `https://your-app.vercel.app`）
- 如有静态资源、上传下载域名也需一并配置

注意：域名需支持 HTTPS，且证书有效。

### 4) 微信开发者工具编译上传

1. 使用微信开发者工具导入 `miniprogram` 工程。
2. 选择对应 AppID，执行编译并进行真机预览。
3. 在「上传」前确认生产环境 API 地址正确。
4. 上传后在公众平台提交审核并发布。

## 四、常见问题

### Q1：Vercel 部署成功但接口 500

排查顺序：
1. 检查环境变量是否完整（尤其 `DATABASE_URL`、`JWT_SECRET`）。
2. 检查 Supabase 是否允许当前连接来源。
3. 查看 Vercel Function Logs 定位报错堆栈。

### Q2：Prisma 迁移失败

常见原因：
- 连接串错误（用户名、密码、库名不一致）
- 使用了受限连接池地址导致迁移失败

处理建议：
- 使用 `DIRECT_URL` 进行迁移直连
- 确认数据库用户权限

### Q3：小程序登录失败（`/api/auth/wechat` 返回错误）

排查项：
1. `WECHAT_APPID` / `WECHAT_SECRET` 是否已在生产环境配置
2. 小程序端是否传入有效 `code`
3. 服务器是否可访问微信 `jscode2session` 接口

### Q4：小程序请求被拦截

请检查微信公众平台中的合法域名配置，确保与实际线上域名一致且 HTTPS 可用。
