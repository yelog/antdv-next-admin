# 从 Starter 接入真实后端

通过 `npm create antdv-next-admin@latest my-admin -- --template starter` 创建**独立项目**。如需使用本地源码，可在原仓库运行 `npm run create -- ../my-admin --template starter`。进入新目录后运行 `npm ci` 和 `npm run dev`。开发配置写入 `.env.development.local`，使用 `npm run build` 构建到 `dist/`，用 `npm run preview` 预览。默认方式可用 Mock 先登录并试用开发版生成器。选择 `--no-mock` 后需要先接入认证和业务接口。

以下运行模式适用于**原仓库**。运行 `npm run dev:starter` 可使用共享源码的 Starter 模式。本地默认用开发 Mock，保留登录、工作台、组织权限、系统管理和新增的业务模块。Starter 和完整版本共用页面源码，构建时排除示例页和关于页，也不再提供对应的菜单、快捷入口和示例通知。

| 用途 | 命令 | 数据来源与输出 |
| --- | --- | --- |
| 本地开发业务项目 | `npm run dev:starter` | 默认由 Vite 提供 Mock，可切换真实 API |
| 发布业务项目 | `npm run build:starter` | 真实 API，默认同源 `/api`，输出 `dist-starter/` |
| 本地开发完整版本 | `npm run dev` | 默认使用开发 Mock，包含示例中心 |
| 发布完整版本 | `npm run build` | 使用生产 API，包含示例中心，输出 `dist/` |
| 发布静态演示 | `npm run build:demo` | 浏览器端 Mock，输出 `dist/` |

`npm run preview:starter` 只预览静态文件。开发 Mock 和开发代理都不会随产物发布，也不会在预览时启用。若要预览同源 API，请用同一个网关提供静态文件和 `/api`。完整生产版和 Demo 共用输出目录，部署前确认构建命令。

## 第一步，切换到真实 API

例如本地后端或网关提供 `http://127.0.0.1:8080/api/users`。独立项目和原仓库完整开发版将以下内容写入 `.env.development.local`，原仓库的 `dev:starter` 模式使用 `.env.starter.local`。保存后重启开发服务。

```dotenv
VITE_USE_MOCK=false
VITE_DEMO_MODE=false
VITE_API_BASE_URL=/api
DEV_API_PROXY_TARGET=http://127.0.0.1:8080
```

开发代理保留 `/api` 前缀。代理目标只填协议、主机和端口，避免重复拼接 `/api`。如需直连允许跨域的 API，可把 `VITE_API_BASE_URL` 改为完整 API 基地址并去掉代理配置。以 `VITE_` 开头的配置会进入浏览器，不能放密钥。

在浏览器打开登录页，确认不再显示演示账号和滑块。用测试账号登录，在后端访问日志里确认收到了 `POST /api/auth/login`。关闭 Mock 后如果只得到一段 HTML，应检查代理目标和网关的 SPA 回退规则，确保 API 路径先于 `index.html` 处理。

## 第二步，先用只读用户跑通列表

以下路径相对于 `VITE_API_BASE_URL`。按 [请求封装](../src/utils/request.ts)、[认证类型](../src/types/auth.ts) 和 [分页类型](../src/types/api.ts) 返回 JSON。成功响应保留外层 `{ code: 200, success: true, message: "OK", data }`。请求拦截器会给已登录请求附加 `Authorization: Bearer <token>`。

| 请求 | 约定 |
| --- | --- |
| `POST /auth/login` | 接收 `username` 和 `password`，返回 `data.token`。如提供刷新能力，再返回 `refreshToken` 和以秒计的 `expiresIn` |
| `GET /auth/info` | 返回当前登录人的 `User`。角色和权限是对象数组，分别从 `roles[].code` 和 `permissions[].code` 读取。第一轮仅给 `system.user.view` |
| `GET /dict/data/all` | 登录后加载字典。尚无字典时，成功响应的 `data` 为 `[]` |
| `GET /users?current=1&pageSize=10` | 支持 `username`、`email`、`status`。返回 `data.list`、筛选后的 `data.total`、`data.current` 和 `data.pageSize`。工作台也会请求一行获取总数 |
| `POST /auth/refresh` | 启用刷新时接收 `{ refreshToken }` 并返回新的登录令牌数据。会话过期返回 401，权限不足返回 403 |

登录后打开 `/organization/user`。用已知用户验证过滤、翻页、空结果和重置。服务端应对每次读写检查实际权限和数据范围。只读用户不应出现创建、编辑、删除入口，接口也应拒绝未授权的写操作。

接通写入时，对照 [用户 API](../src/api/user.ts) 实现 `POST /users`、`PUT /users/{id}` 和 `DELETE /users/{id}`，分别授予 `system.user.create`、`system.user.edit` 和 `system.user.delete`。创建和编辑会请求 `GET /roles?current=1&pageSize=200` 获取可选角色。保持行 ID 为稳定字符串。失败时返回明确错误，避免返回一份看似成功的空列表。

## 范例，接入 ContiNew Admin v4.2.0 用户分页

[可执行的只读适配函数](examples/continew-users.ts)按 [ContiNew 4.x 归档手册](https://continew.top/docs/admin/4.x/manual/system/user)及相同版本的前端代码编写。5.x 或自定义部署请先核对实际接口文档。此范例只处理用户列表，登录、租户选择、令牌续期、角色分配和写入需要按部署单独对接。

将函数放在能访问 ContiNew 的服务端网关，复制时同步调整文件开头两个类型导入的路径。在网关已完成登录、租户校验和授权的 `GET /api/users` 处理器中调用它。以下函数使用 Web 标准的 Request 和 Response，`session` 由网关提供，`origin` 是服务端固定配置的 ContiNew 服务地址。

```ts
import { readContiNewUsers } from './examples/continew-users';

export function listUsers(
  request: Request,
  session: { accessToken: string; tenantId?: string },
  origin: string,
): Promise<Response> {
  const headers = new Headers({ Authorization: 'Bearer ' + session.accessToken });
  if (session.tenantId) headers.set('X-Tenant-Id', session.tenantId);

  return readContiNewUsers(new URL(request.url).searchParams, (path) =>
    fetch(new URL(path, origin), { headers, redirect: 'error', signal: request.signal }),
  );
}
```

- 上游[用户接口](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/apis/system/user.ts)的分页地址是 `GET /system/user`。按[分页类型](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/types/api.d.ts)把 `current/pageSize` 转为 `page/size`，保留上游 `data.list` 和 `data.total`。
- 按[用户查询定义](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/apis/system/type.ts)和[官方页面](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/views/system/user/index.vue)将用户名输入映射为 `description`，搜索范围还包括昵称和描述。启用、禁用分别映射为 1、2。该查询未提供独立邮箱筛选，接入时从[用户页](../src/views/system/user/index.vue)的 `searchFormItems` 移除邮箱，并将用户名搜索标签改为关键词。适配函数遇到邮箱条件会返回 400。
- ContiNew [默认成功码为 0](https://continew.top/docs/admin/4.x/reference/environment)。网关把成功结果转换为本项目的 200 响应，保留 401 和 403。按[官方请求实现](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/utils/http.ts)使用当前用户的访问令牌，在启用租户时附带已校验的租户 ID。仅当当前用户有上游 `system:user:list` 权限时才映射出 `system.user.view`。
- 昵称映射到 `realName`，未知性别留空。列表行缺少本项目完整的角色和权限对象，示例返回空数组。角色列暂时留空，切勿将这些空数组回写给上游。

可先运行 `npm run test:unit:run -- tests/unit/continew-users.spec.ts` 检查参数转换和错误处理，再用真实测试账号联调。单元测试使用本地响应样本，不连接外部实例。

## 第三步，检查发布产物

独立项目运行 `npm run type-check`、`npm run lint`、`npm run test:unit:run` 和 `npm run build`，发布 `dist/`。原仓库可运行 `npm run test:build` 验证登录入口、Starter 路由和 Mock 开关，再运行 `npm run build:starter`，发布 `dist-starter/`。为 `/api` 配置后端转发，其他业务地址回退到 `index.html`。最后直接刷新 `/organization/user`，复核权限、筛选和真实接口请求。
