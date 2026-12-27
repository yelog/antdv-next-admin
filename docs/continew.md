# 用 ContiNew Admin v4.2.0 接入只读用户和公告

适用于已有 4.2.0 后端和同源认证网关的团队。项目包含[前端适配器](../src/adapters/continew.ts)、离线样本和公告页 OpenAPI 示例。4.x 已归档，使用 5.x 或二次开发版本时需重新核对接口。[官方版本说明](https://continew.top/docs/admin/4.x/manual/system/notice)

## 离线检查

在已安装依赖的 Starter、Full 或源码仓库中，将以下配置写入 `.env.development.local`。已有配置只需更新对应字段。原仓库使用 `dev:starter` 时改为 `.env.starter.local`，并在 doctor 参数中加 `--mode starter`。

```dotenv
VITE_USE_MOCK=false
VITE_DEMO_MODE=false
VITE_BACKEND_ADAPTER=continew
VITE_API_BASE_URL=/api
DEV_API_PROXY_TARGET=http://127.0.0.1:8080
```

把最后一行换成自己的开发网关地址。开发代理保留 `/api`，只填协议、主机和端口。生产环境需同步设置适配器和同源 API 基地址，并由生产网关处理 `/api`。

```bash
npm run doctor -- --sample docs/examples/continew-check.json
npm run test:unit:run -- tests/unit/continew-adapter.spec.ts tests/unit/continew-users.spec.ts
```

[样本](examples/continew-check.json)展示四份完整响应。doctor 在本地检查登录、当前用户、字典和用户列表。单测在 Axios 传输层模拟网关，覆盖登录、业务 401、刷新后重试、退出和权限过滤。两条命令都不需要真实账号。请勿把真实密码、令牌、Cookie 或个人资料写进样本。

## 同源网关约定

登录页只有账号和密码。**请先确认网关支持下表中的登录约定。** 原生 ContiNew 的账号登录还涉及客户端标识、密码加密、租户和按配置启用的验证码。只把代理指向原生服务无法补齐这些信息。[官方登录表单](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/views/login/components/account/index.vue) 与 [登录请求](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/stores/modules/user.ts)

表内地址相对于 `/api`。网关保留上游的 `code`、`success`、`msg`、`data`，由适配器将成功码 0 映射为项目的 200，保留 401 和 403。[响应约定](https://continew.top/docs/admin/4.x/reference/environment) 与 [认证 API](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/apis/auth/index.ts)

| 浏览器请求 | 网关与适配器的分工 |
| --- | --- |
| `POST /auth/login` | 向本方网关提交 `authType=ACCOUNT`、`username` 和 `password`。网关按部署要求完成上游认证，返回 `data.accessToken` 和以秒计的 `data.expiresIn`，并向浏览器设置 HttpOnly 刷新 Cookie。 |
| `GET /auth/user/info` | 使用 Bearer 访问令牌。返回字符串 `id`、`username`、`nickname`、字符串数组 `roles` 和 `permissions`。遇到 `pwdExpired=true` 时先回到原系统更新密码。 |
| `POST /auth/refresh` | 业务请求返回 401 后，用 HttpOnly Cookie 续期。前端不传请求体，网关处理 Cookie 轮换，响应字段与登录一致。 |
| `POST /auth/logout` | 主动退出时通知网关注销会话，网关还需清除刷新 Cookie。 |
| `GET /system/common/dict/notice_type` | 加载公告类型 `{ label, value }[]`，适配为本地 `notice_type` 字典。 |
| `GET /system/user` | 将 `current/pageSize` 转为 `page/size`。用户名输入映射为 `description`，启用和禁用分别对应 1 和 2。隐藏独立邮箱筛选。 |
| `GET /system/notice` | 由下方生成页请求，支持 `title` 和 `type` 筛选。与用户列表一样，响应包含 `data.list` 和筛选后的 `data.total`。 |

网关需校验租户归属，并按部署要求补充客户端标识和租户头。生产环境使用 HTTPS，确保 Cookie 的作用域覆盖刷新与退出路径。若部署要求用户完成验证码或选择租户，必须先接入对应交互并把结果交给认证服务。示例不包含认证网关、验证码界面或租户选择器。[官方请求处理](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/utils/http.ts) 与 [认证类型](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/apis/auth/type.ts)

只显式映射 `system:user:list` → `system.user.view` 和 `system:notice:list` → `system.notice.view`。角色名、通配符和写入权限不会自动授予页面访问权。若部署的权限码不同，核对后调整适配器的 `reads`。每次访问和数据范围都应由服务端授权。原系统的角色分配、表单写入及其他管理接口不在此例范围内。[用户管理](https://continew.top/docs/admin/4.x/manual/system/user) · [字典接口](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/apis/system/common.ts) · [公告接口](https://github.com/continew-org/continew-admin-ui/blob/v4.2.0/src/apis/system/notice.ts)

## 生成公告页并联调

先用[脱敏的公告样例](examples/continew-notices.json)预览。确认项目中没有同名页面和接口后再写入。

```bash
npm run generate:page -- --openapi docs/examples/continew-notices.json --path /system/notice --name notice --dry-run
npm run generate:page -- --openapi docs/examples/continew-notices.json --path /system/notice --name notice --write
npm run test:unit:run -- tests/unit/notice-generated.spec.ts
npm run type-check
npm run dev
```

若需要把公告类型值改为字典标签，可在写入前用 `--print-config` 导出建议配置，把 `type` 字段的 `dict` 设为 `notice_type`，再用调整后的配置生成。[配置和预览步骤](page-generator.md)

1. 网关就绪后，可执行 `npm run doctor -- --probe` 检查匿名访问当前用户接口。收到 401 或 403 只说明接口可达，接下来仍需用测试账号登录。
2. 未登录时打开 `/system/notice`。用具有公告读取权限的账号登录后，应回到原页面。核对实际请求的 `page` 和 `size`，按标题查询、清空条件、翻页并刷新。
3. 打开 `/organization/user`，验证用户筛选、空结果及只读按钮权限。用户列表只能映射摘要，角色和权限数组保持为空，禁止将摘要回写给上游。
4. 在测试环境检查访问令牌到期后的刷新和退出。随后用没有相应权限的账号登录，确认受限菜单和数据都不可访问。

若已有网关负责把 ContiNew 用户分页转换为项目默认格式，请继续使用 [默认适配器和网关示例](integration.md)，避免在浏览器中重复映射。
