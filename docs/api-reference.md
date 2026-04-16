# API 快速参考

说明：
- 基础前缀：`/api`
- 鉴权方式：JWT（支持 Cookie 或 `Authorization: Bearer <token>`）
- 权限说明中「本人」指与该资源直接关联的当前登录用户

## 认证模块

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | 公开 | 管理员/咨询师邮箱密码登录并写入会话 Cookie |
| POST | `/api/auth/wechat` | 公开 | 微信 code 换取会话并返回 visitor token |
| GET | `/api/auth/me` | 登录用户 | 获取当前登录用户资料 |
| POST | `/api/auth/logout` | 公开 | 清理登录态 Cookie |

## 咨询师模块

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| GET | `/api/counselors` | 公开 | 分页查询咨询师列表 |
| POST | `/api/counselors` | 管理员 | 创建咨询师账号与档案 |
| GET | `/api/counselors/:id` | 公开 | 获取咨询师详情 |
| PUT | `/api/counselors/:id` | 管理员 / 该咨询师本人 | 更新咨询师档案 |
| DELETE | `/api/counselors/:id` | 管理员 | 软删除咨询师（置为 INACTIVE） |

## 排班模块

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| GET | `/api/schedules` | 公开 | 按咨询师和日期范围查询排班 |
| POST | `/api/schedules` | 管理员 / 该咨询师本人 | 创建单条排班 |
| POST | `/api/schedules/batch` | 管理员 / 该咨询师本人 | 按周规则批量创建排班 |
| PUT | `/api/schedules/:id` | 管理员 / 该咨询师本人 | 更新排班时间或状态 |
| DELETE | `/api/schedules/:id` | 管理员 / 该咨询师本人 | 删除可删除状态的排班 |

## 预约模块

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| GET | `/api/appointments` | 登录用户 | 分页查询预约（按角色自动过滤） |
| POST | `/api/appointments` | 来访者 | 创建预约并锁定排班 |
| GET | `/api/appointments/:id` | 管理员 / 该预约来访者 / 对应咨询师 | 获取预约详情 |
| PUT | `/api/appointments/:id/confirm` | 管理员 / 对应咨询师 | 确认预约并可分配咨询室 |
| PUT | `/api/appointments/:id/complete` | 管理员 / 对应咨询师 | 完成预约 |
| PUT | `/api/appointments/:id/cancel` | 管理员 / 咨询师 / 该预约来访者 | 取消预约并回滚关联状态 |

## 咨询室模块

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| GET | `/api/rooms` | 登录用户 | 查询咨询室列表（非管理员仅返回 ACTIVE） |
| POST | `/api/rooms` | 管理员 | 创建咨询室 |
| GET | `/api/rooms/:id` | 登录用户 | 获取咨询室详情 |
| PUT | `/api/rooms/:id` | 管理员 | 更新咨询室信息 |
| DELETE | `/api/rooms/:id` | 管理员 | 软删除咨询室（置为 INACTIVE） |
| GET | `/api/rooms/availability` | 登录用户 | 按时段查询可用咨询室 |

## 账单模块

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| GET | `/api/bills` | 管理员 / 咨询师 | 分页查询账单列表 |
| GET | `/api/bills/:id` | 管理员 / 该账单来访者 / 对应咨询师 | 获取账单详情 |
| PUT | `/api/bills/:id/pay` | 管理员 | 标记账单为已支付 |
| GET | `/api/bills/stats` | 管理员 | 查询账单与营收统计 |

## 话术模块

### 话术分类

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| GET | `/api/scripts/categories` | 登录用户 | 获取话术分类列表 |
| POST | `/api/scripts/categories` | 管理员 | 创建话术分类 |
| PUT | `/api/scripts/categories/:id` | 管理员 | 更新话术分类 |
| DELETE | `/api/scripts/categories/:id` | 管理员 | 删除无模板引用的分类 |

### 话术模板

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| GET | `/api/scripts/templates` | 登录用户 | 分页查询话术模板 |
| POST | `/api/scripts/templates` | 管理员 / 咨询师 | 创建话术模板 |
| GET | `/api/scripts/templates/:id` | 登录用户 | 获取模板详情并增加浏览计数 |
| PUT | `/api/scripts/templates/:id` | 管理员 / 咨询师 | 更新话术模板 |
| DELETE | `/api/scripts/templates/:id` | 管理员 | 删除话术模板 |

### 话术节点

| Method | Path | 权限 | 描述 |
| --- | --- | --- | --- |
| GET | `/api/scripts/templates/:id/nodes` | 登录用户 | 获取模板节点树 |
| POST | `/api/scripts/templates/:id/nodes` | 管理员 / 咨询师 | 为模板新增节点 |
| PUT | `/api/scripts/nodes/:id` | 管理员 / 咨询师 | 更新节点内容或层级 |
| DELETE | `/api/scripts/nodes/:id` | 管理员 / 咨询师 | 删除节点 |
