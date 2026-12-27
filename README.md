# Antdv Next Admin

用 Vue 3、TypeScript 和 antdv-next 搭建管理后台。选择精简项目或完整示例，再从分页响应或 OpenAPI 3 JSON 生成可编辑的 Vue 页面、接口、权限、Mock 和测试。

[初始化项目](#快速开始) · [试用订单生成器](docs/page-generator.md) · [对接真实后端](docs/integration.md) · [AI 业务开发工作流](docs/ai-workflows.md)

[![Vue](https://img.shields.io/badge/Vue-3.5-brightgreen.svg)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-blue.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-purple.svg)](https://vite.dev/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## 预览

在线体验: [https://antdv-next-admin.yelog.org/dashboard](https://antdv-next-admin.yelog.org/dashboard)

![管理工作台的操作趋势、最近操作和常用入口](docs/images/workspace-overview.png)

工作台按当前角色展示数据。管理员可以查看近 7 天的操作趋势和最近操作，并进入日志明细。普通用户可以从最近访问和收藏返回自己有权打开的页面。销售看板位于「示例中心 → 业务脚手架」。

开发 Mock 和在线演示提供以下账号，生产登录页由实际身份服务验证凭据。

```text
管理员: admin / 123456
普通用户: user / 123456
```

## 快速开始

### 创建独立项目

建议使用 Node.js 22.18+ 或更新的 LTS 版本和 npm。在准备存放项目的目录中运行以下命令，按提示选择目录、模板和功能。默认在当前目录下生成 `my-admin`。

```bash
npm create antdv-next-admin
```

npm 会调用独立的 [create-antdv-next-admin](packages/create-antdv-next-admin/README.md)。模板随包提供，无需克隆仓库。若当前 npm 源尚无此包，可[从源码创建](#从源码创建)。

也可以跳过交互，直接指定项目目录和模板。将工具参数放在 `--` 后面。

```bash
npm create antdv-next-admin@latest my-admin -- --template starter
```

任选上面一种方式。创建完成后，在新项目中安装依赖并启动开发服务。

```bash
cd my-admin
npm ci
npm run dev
```

目标必须是新目录或空目录。新项目包含独立的 `package.json`、按模板裁剪的 npm 锁文件和 README。已有文件不会被覆盖。

| `--template` | 适用场景 | 默认内容 |
| --- | --- | --- |
| `minimal` | 自行设计认证与业务结构 | Vue、Vue Router、antdv-next、极简布局和首页。没有鉴权、Mock 和生成器 |
| `starter`（默认） | 接入业务接口 | 登录、权限、工作台、组织与系统管理、Pro 组件、开发用页面生成器、本地 Mock 和 AI Skill，界面默认中文 |
| `full` | 查看完整示例或发布演示 | 全部示例、四语、图表、编辑器、Mock 和 AI Skill。启用 Mock 时保留 `build:demo` |

Starter 可加 `--i18n` 启用中英日韩四语切换、`--charts` 引入 ECharts 和趋势工作台、`--editors` 引入 TipTap、Milkdown 和 CodeMirror。Full 的示例依赖这三项。两种后台模板都可以用 `--no-skills` 去掉 Agent 入口，或用 `--no-mock` 移除 Mock 及依赖并直接[配置真实 API](docs/integration.md)。登录权限、Pro 表格与表单随后台模板一起提供。

```bash
npm create antdv-next-admin@latest ops -- --template starter --i18n --charts --no-mock
npm create antdv-next-admin@latest -- --help
```

在新项目里用 `npm run build` 构建到 `dist/`。默认 Starter 登录后打开 [页面生成器](http://localhost:3000/examples/generator)，点击「试用订单 OpenAPI」，选择 GET 路径，核对主键、分页和查询参数。可以展开嵌套字段、排除字段或只显示数组数量。下载配置后运行 `npm run generate:page -- orders.json` 预览，核对后追加 `--write`。详见[页面生成与验收](docs/page-generator.md)。

### 从源码创建

如果需要使用本地修改或尚未发布的模板，在原仓库根目录运行 `npm run create` 可交互选择，默认目录为 `../my-admin`。原仓库无需安装依赖。也可以直接指定参数。

```bash
npm run create -- ../my-admin --template starter
cd ../my-admin
npm ci
npm run dev
```

本地命令读取当前工作区的源码。建议从干净的检出开始。有关包的构建、离线试用和发布，参见[初始化工具维护指南](docs/create-package.md)。

### 使用后端适配和 AI 工作流

以下命令适用于原仓库，以及通过 `create-antdv-next-admin@0.2.0` 或更新版本创建的 Starter 和 Full。Minimal 不带后端和生成器。

```bash
npm run doctor
npm run generate:page -- --openapi src/views/examples/generator/orders-openapi.json --path /orders --name order --dry-run
```

第一条检查当前环境。第二条从本地 OpenAPI 预览只读订单页，不需要登录。核对 `system.order.view`、主键、分页和筛选后，将 `--dry-run` 改为 `--write` 即可创建文件。用 `--print-config` 可将建议配置交给编程助手调整。[CLI 选项和冲突处理](docs/page-generator.md) · [六类可直接使用的 AI 任务](docs/ai-workflows.md)

### 直接运行原仓库

原仓库同时维护完整示例和 Starter 构建模式。若需要裁剪源码和依赖，请使用上面的初始化命令。

CI 使用 pnpm 10 和 `pnpm install --frozen-lockfile`。更新依赖时请同步 `package-lock.json` 和 `pnpm-lock.yaml`。当前 `vue-tsc@3.4.1` 依赖 TypeScript 6 的 `typescript/lib/tsc` 入口，升级到 TypeScript 7 前需要先确认 `npm run type-check` 可以正常运行。

```bash
npm ci
npm run dev
```

开发服务默认运行在 `http://localhost:3000`。

| 目标 | 开发 | 构建 |
| --- | --- | --- |
| 直接开始业务项目，保留工作台、权限和系统管理 | `npm run dev:starter` | `npm run build:starter`，使用真实 API，输出到 `dist-starter/` |
| 浏览全部示例，使用页面生成器 | `npm run dev` | `npm run build`，使用真实 API，输出到 `dist/` |
| 发布独立的静态演示 | 本地使用 `npm run preview` 预览已构建的 Demo | `npm run build:demo`，使用浏览器 Mock，输出到 `dist/` |

从完整版本的「示例中心 → 快速开始 → 页面生成器」粘贴脱敏分页响应或 OpenAPI 3 JSON。核对字段和权限，预览 Vue 页面、API、路由与四语、两套 Mock 和测试，再下载配置。运行下面的命令试用设备别名样例，只有显式添加 `--write` 才会创建文件。

```bash
npm run generate:page -- src/views/examples/generator/asset-alias.json
```

[页面生成器与验收步骤](docs/page-generator.md) · [切换真实后端与 ContiNew 用户分页示例](docs/integration.md)

## 工作台与日常操作

- 从工作台的趋势图或失败记录进入操作日志。保存「今天」的筛选后，可在下次访问时按当天日期打开。用 `Ctrl/⌘ + K` 搜索视图名，也可以搜索「创建用户」或当日失败日志。入口按权限展示。
- 用户管理和操作日志可以保存个人视图。列设置与允许的筛选条件按当前账号和页面保存在本机。用户名、邮箱不会进入视图配置和分享链接。复制筛选链接只携带允许分享的字段。
- 用户导出使用上一次成功查询的全部匹配结果，最多 10,000 条。分页总数发生变化、缺行或主键重复时中止。导入 CSV 先检查用户名、真实姓名和邮箱，确认后只提交有效行，可下载失败明细。手机端在「更多」中找到导入和导出。

常用验证命令:

```bash
npm run lint             # oxlint src mock
npm run format:check     # oxfmt --check src mock
npm run type-check       # vue-tsc --noEmit
npm run test:unit:run    # Vitest one-shot
npm run build            # 仅生产构建
npm run build:demo       # 在线 Demo 构建，启用浏览器端 Mock
npm run build:check      # 类型检查 + 生产构建
npm run build:demo:check # 类型检查 + 在线 Demo 构建
npm run preview          # 预览生产构建
```

发布或提交前建议执行:

```bash
npm run lint && npm run format:check && npm run type-check && npm run test:unit:run && npm run build:check
```

## Agent 开发工作流

在仓库内使用编程 Agent 时，可以指定 `antdv-next-admin` Skill。它按任务加载页面生成、局部修改、后端适配、复杂表单、故障排查或验收指南。[业务 Skill](.agents/skills/antdv-next-admin/SKILL.md) · [通用项目约定](AGENTS.md) · [Claude Code 入口](CLAUDE.md)

- 开发工作流、日志筛选和验收范围。[实施计划](docs/plans/2026-11-22-agent-workflows-and-log-filters.md)
- 操作日志的自然语言筛选。[日志筛选说明](docs/log-filter-intent.md)

## 技术栈

- 核心框架: Vue 3.5、TypeScript 6、Vite 8、Pinia 4、Vue Router 5、vue-i18n 11
- UI 与图标: antdv-next、@antdv-next/icons、Iconify
- 样式体系: CSS Variables、Tailwind CSS 4、SCSS
- 数据与 Mock: Axios、vite-plugin-mock-dev-server、@faker-js/faker
- 编辑器: TipTap、Milkdown、CodeMirror
- 图表: ECharts、vue-echarts
- 工程化: vue-tsc、Vitest、Playwright、oxlint、oxfmt

## 架构概览

核心执行链路:

```text
src/main.ts
  -> 注册 Pinia / Router / i18n / directives / 全局组件默认属性

src/router/routes.ts
  -> staticRoutes / basicRoutes / asyncRoutes

src/router/guards.ts
  -> 登录态校验 / 动态路由注入 / 字典预加载 / Tabs 初始化

src/stores/permission.ts
  -> 根据角色与权限过滤 asyncRoutes 并生成菜单

src/utils/request.ts
  -> Axios 封装 / Token 注入 / 401 refresh / 错误跳转
```

关键目录:

```text
src/adapters/             # 默认契约、自定义后端和 ContiNew 网关适配
src/api/                  # 业务 API 封装
src/assets/styles/        # 全局样式、主题变量、动画、Tailwind 入口
src/components/Layout/    # 后台主布局、菜单、顶部栏、Tabs、设置抽屉
src/components/Pro/       # 配置化 Pro 组件
src/components/Captcha/   # 滑块、旋转、拼图、点选验证码统一导出
src/composables/          # 权限、水印、全屏等组合式函数
src/constants/            # 权限码等常量
src/directives/           # 自定义指令，包括 v-permission
src/locales/              # zh-CN / en-US / ja-JP / ko-KR 国际化资源
src/router/               # 路由表、守卫、权限过滤工具
src/stores/               # 按领域拆分的 Pinia stores
src/types/                # API、路由、Pro 组件等共享类型
src/utils/                # 请求、存储、i18n、图标等工具
src/views/                # 页面与示例
mock/data/                # Mock 数据源
mock/handlers/            # Mock 接口处理器
src/mock/browser.ts       # 静态 Demo 的浏览器端 Mock
packages/create-antdv-next-admin/  # 独立 npm 初始化工具及模板
tests/build/              # 生产构建产物和初始化工具检查
tests/unit/               # Vitest 单元测试
tests/e2e/                # Playwright 静态 Demo 回归
```

## 功能矩阵

| 能力 | 说明 |
| --- | --- |
| 权限系统 | RBAC、动态路由、按钮权限、`v-permission` 指令、`usePermission()` 组合式函数、`PermissionButton` 组件 |
| 路由系统 | 静态路由、基础登录路由、权限动态路由、404 动态路由恢复 |
| 布局系统 | 垂直/水平布局、响应式侧边栏、面包屑、多标签页、右键菜单、全局搜索 |
| 主题系统 | 亮色、暗色、跟随系统、6 种主题色、灰色模式、色弱模式、CSS Variables 驱动 |
| 国际化 | 支持 `zh-CN`、`en-US`、`ja-JP`、`ko-KR`，非默认语言按需异步加载 |
| Mock 数据 | 覆盖认证、用户、角色、权限、部门、字典、配置、文件、日志、Dashboard 等模块 |
| 内容编辑 | TipTap 富文本、Milkdown Markdown、CodeMirror 代码编辑器 |
| 示例体系 | ProTable、复杂表单、主从表、虚拟表格、JSON 输入、i18n 输入、高级筛选、导入导出、请求鉴权、RBAC、可观测性、测试示例等 |
| 工程质量 | strict TypeScript、Vitest、oxlint、oxfmt、vue-tsc、生产构建检查 |

## Pro 组件

`src/components/Pro/` 提供以下配置化组件:

| 组件 | 定位 |
| --- | --- |
| ProTable | 配置化表格，支持请求、搜索、分页、工具栏、列设置、表头过滤、列宽调整、行操作 |
| ProForm | 配置化表单，支持网格布局、校验、动态选项和自定义渲染 |
| ProModal | 增强弹窗，支持拖拽、全屏和表单集成 |
| ProDescriptions | 配置化描述列表 |
| ProDetail | 详情页布局和 Tabs |
| ProChart | ECharts 图表封装 |
| ProStatCard | 统计卡片 |
| ProStepForm | 分步表单 |
| ProSplitLayout | 分栏布局 |
| ProUpload | 上传组件封装 |
| ProStatus | dot/tag/badge 状态展示 |
| ProCodeEditor | CodeMirror 代码编辑器 |

ProTable 的请求函数返回 `ProTableRequestResult`。用户管理页调用 `getUserList`，把接口信封中的 `response.data.list` 和 `response.data.total` 分别映射到表格的 `data` 和 `total`。[用户管理页](src/views/system/user/index.vue)

```vue
<ProTable :columns="columns" :request="fetchTableData" :search="{ formItems: searchFormItems }" />
```

搜索字段及顺序由 `search.formItems` 的 `ProFormItem[]` 独立配置。简单列表也可以用 `columns` 中的 `search: true` 自动生成搜索项。[独立搜索示例](.agents/skills/antdv-next-admin/SKILL.md#独立配置搜索)

## 权限用法

路由 `meta.requiredPermissions` 优先复用 `src/constants/permissions.ts` 的读取权限常量。按钮按实际操作权限控制，例如用户示例使用 `system.user.create`、`system.user.edit`、`system.user.delete`。[权限示例页](src/views/examples/scaffold/rbac/index.vue)

模板指令:

```vue
<a-button v-permission="'system.user.create'">创建用户</a-button>
<a-button v-permission="['system.user.edit', 'system.user.delete']">操作</a-button>
<a-button v-permission.all="['system.user.edit', 'system.user.delete']">管理</a-button>
```

组合式函数:

```ts
const { can, canAll, hasRole } = usePermission();

if (can("system.user.create")) {
  // 有创建权限
}

if (canAll(["system.user.edit", "system.user.delete"])) {
  // 同时拥有编辑和删除用户权限
}

if (hasRole("admin")) {
  // 管理员角色
}
```

组件方式:

```vue
<PermissionButton permission="system.user.create">
  <a-button>创建用户</a-button>
</PermissionButton>
```

## 环境变量与后端接入

开发 Mock 和静态 Demo 使用默认契约。连接自己的服务时，在 `.env.development.local` 关闭 Mock，并设置 `VITE_BACKEND_ADAPTER`。未设置时使用 `default`。后端以业务码 0 表示成功，且令牌在 `data.accessToken` 时，可从 [custom 示例](src/adapters/custom.ts) 开始。使用 `continew` 时需要[同源认证网关](docs/continew.md)。

```bash
# 选用 custom 后，在本地核对脱敏响应
npm run doctor -- --sample docs/examples/custom-responses.json
# 仅在配置好目标后，向当前用户接口发送一次匿名 GET
npm run doctor -- --probe
```

详见[适配器选项、开发代理和联调验收](docs/integration.md)。生成页面仍按各自的接口契约转换列表和分页。

开发环境默认启用 Vite Mock 服务:

```bash
VITE_USE_MOCK=true
VITE_API_BASE_URL=/api
```

真实生产构建默认关闭 Mock。发布真实项目时，请将 `.env.production` 中的 API 地址替换为你的后端服务:

```bash
VITE_USE_MOCK=false
VITE_DEMO_MODE=false
VITE_API_BASE_URL=https://your-api-domain.com/api
```

在线 Demo 使用独立的 `.env.demo`，通过浏览器端 Mock 支持 GitHub Pages 等纯静态托管:

```bash
VITE_USE_MOCK=true
VITE_DEMO_MODE=true
VITE_API_BASE_URL=/api
```

真实生产发布使用 `npm run build`；在线 Demo 发布使用 `npm run build:demo`。不要将 `.env.demo` 作为真实项目的生产配置。

接口响应建议遵循:

```ts
interface ApiResponse<T> {
  code: number;
  data: T;
  message: string;
  success: boolean;
}
```

`src/utils/request.ts` 的响应拦截器返回 Axios `response.data` 中的业务响应信封。默认契约以 `200` 为成功码，其他适配器在进入业务处理前按配置转换。业务 API 的返回类型应包括调用方使用的信封和内部数据。

## Mock 数据

开发环境通过 `vite-plugin-mock-dev-server` 提供 `/api` 前缀的 Mock 接口。关闭 `VITE_USE_MOCK` 后可用 `DEV_API_PROXY_TARGET` 配置开发代理，开发 Mock 和代理不会进入静态预览。在线 Demo 由 `VITE_DEMO_MODE=true` 启用浏览器端 Mock，默认兼容未注册的请求。设置 `VITE_STRICT_MOCK=true` 时，未注册接口返回业务错误码 404。Playwright 回归默认启用严格模式。

已覆盖模块:

- 认证: `/api/auth/login`、`/api/auth/logout`、`/api/auth/info`、`/api/auth/refresh`
- 用户: `/api/users`、`/api/users/:id`、`/api/users/batch`、`/api/users/change-password`
- 角色: `/api/roles`
- 权限: `/api/permissions`、`/api/permissions/tree`、`/api/permissions/user`
- 部门: `/api/dept/tree`、`/api/dept/list`、`/api/dept`
- 字典: `/api/dict/types`、`/api/dict/type/list`、`/api/dict/data/list`、`/api/dict/data/:typeCode`
- 配置: `/api/config/list`、`/api/config/key/:key`、`/api/config`
- 文件: `/api/file/list`、`/api/file/:id`、`/api/file/upload`
- 日志: `/api/log/operation/list`、`/api/log/login/list`
- Dashboard: `/api/dashboard/stats`、`/api/dashboard/sales-trend`、`/api/dashboard/user-distribution`、`/api/dashboard/activities`、`/api/dashboard/chart-data`

新增 Mock 接口时通常涉及以下文件，两套 Mock 应使用相同的过滤、分页与响应契约。

```text
mock/data/[entity].data.ts
mock/handlers/[entity].mock.ts
src/mock/browser.ts
src/api/[entity].ts
src/types/[entity].ts
```

## 测试

单元测试使用 Vitest，配置在 `vitest.config.ts`:

```bash
npm run test:unit       # watch mode
npm run test:unit:run   # one-shot
```

当前单测覆盖路由权限过滤、ProTable 请求、搜索、表头过滤和关键词搜索等逻辑。

构建和浏览器回归可通过下面的命令运行。Playwright 会构建并启动本地静态 Demo，覆盖两种演示角色登录、用户筛选以及页签缓存。

```bash
npm run test:create      # 仅验证初始化工具，包括通过本地临时 npm 源创建项目
npm run test:build       # 包含初始化工具回归和生产登录入口检查
npx playwright install --only-shell chromium
npm run test:e2e         # 在 Chromium 中运行 Demo 回归
```

## 开发约定

- TypeScript 开启 `strict`、`noUnusedLocals` 和 `noUnusedParameters`，不要用无意义的死参数或类型压制掩盖问题。
- 路径别名 `@/` 指向 `src/`。
- 可复用 Vue 组件使用 PascalCase 文件名；路由页面按目录组织，入口通常为 `index.vue`。
- Vue 组件使用 Composition API 和 `<script setup lang="ts">`。
- Pinia Store 使用 setup 语法，并按领域拆分。
- 主题相关样式优先使用 `src/assets/styles/variables.css` 中的 CSS Variables；SCSS 和 Tailwind 可用于局部样式与工具类。
- Antdv 组件通过 `unplugin-vue-components` 和 `AntdvNextResolver` 自动导入，但 `Select`、`DatePicker`、`DateRangePicker` 被排除，相关封装或使用需注意显式处理。
- 全局默认组件属性在 `src/components/Global/defaultComponentProps.ts` 注册，修改基础表单控件行为前应先检查这里。
- 登录态、语言、主题、Tabs 等状态会持久化到 localStorage；调试权限、路由或菜单问题时可清理本地存储后重新登录。
- 修改 `asyncRoutes`、权限码或角色权限后，建议退出登录或刷新会话再验证，避免旧的动态路由和 Tabs 缓存影响判断。

## 模块划分

- 组织管理: 部门、用户、角色、权限
- 系统管理: 配置、字典、文件、日志
- 示例中心: 快速开始、表单输入、内容编辑、基础交互、业务脚手架、安全工程、集成导航、异常页

## 许可证

MIT License

## 致谢

- [Vue 3](https://vuejs.org/)
- [Vite](https://vite.dev/)
- [Ant Design Vue](https://antdv.com/)
- [Antdv Next](https://github.com/antdv-next/antdv-next)
- [vue-vben-admin](https://github.com/vbenjs/vue-vben-admin)
- [Ant Design Pro Vue](https://pro.antdv.com/)
