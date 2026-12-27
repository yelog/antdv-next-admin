# create-antdv-next-admin

用 Vue 3、TypeScript、Vite 和 antdv-next 创建独立的管理后台。初始化工具只使用 Node.js 内置模块，模板随 npm 包提供。

## 创建项目

推荐 Node.js 22.18+ 或更新的 LTS 版本。在存放项目的目录里运行以下命令，按提示选择目录、模板和功能。

```bash
npm create antdv-next-admin
```

默认在当前目录下创建 `my-admin`。也可以直接指定目录，跳过交互。将初始化工具的选项放在 `--` 后面。

```bash
npm create antdv-next-admin@latest my-admin -- --template starter
```

两种方式任选其一。目标必须是新目录或空目录。生成后进入新项目，安装依赖并启动开发服务。

```bash
cd my-admin
npm ci
npm run dev
```

使用默认 Starter 时，在 [http://localhost:3000](http://localhost:3000) 用演示账号 `admin` / `123456` 登录，访问 `/examples/generator`。点击「试用订单 OpenAPI」可以体验从接口生成业务页。接入真实后端前请阅读新项目中的 `docs/integration.md`。

## 模板与选项

| 模板 | 默认内容 |
| --- | --- |
| `minimal` | 布局、Vue Router 和首页。没有登录、Mock 或生成器 |
| `starter` | 登录、权限、Pro 组件、组织与系统管理、开发用页面生成器、Mock 和 AI Skill，默认中文 |
| `full` | 完整示例、四语、图表、编辑器、Mock 和 AI Skill。保留 Mock 时可构建静态 Demo |

- Starter 可选 `--i18n`、`--charts` 和 `--editors`，分别启用中英日韩四语、图表工作台和编辑器。Full 依赖这三项。
- Starter 和 Full 可用 `--no-mock` 移除 Mock 和相关依赖，此时需要先配置真实后端。使用 `--no-skills` 可以移除 AI 开发指南和 Skill。
- 指定目录后加 `--interactive` 可继续交互选择。使用 `--help` 查看全部选项，`--version` 查看工具版本。

```bash
npm create antdv-next-admin@latest portal -- --template minimal
npm create antdv-next-admin@latest ops -- --template starter --i18n --charts --no-mock
npm create antdv-next-admin@latest demo -- --template full
npm create antdv-next-admin@latest -- --help
```

## 后端适配和 AI 工作流

从 0.2.0 起，Starter 和 Full 内置后端适配与 AI 开发指南。在新项目目录中执行 `npm ci` 后，可用以下命令检查配置和预览订单页。

```bash
npm run doctor
npm run generate:page -- --openapi src/views/examples/generator/orders-openapi.json --path /orders --name order --dry-run
```

按生成项目中的 `docs/integration.md` 选择适配器，按 `docs/ai-workflows.md` 预览、写入和验收业务页。只有 `--write` 会创建页面文件。`--no-skills` 保留普通文档和 CLI。

[项目源码](https://github.com/yelog/antdv-next-admin) · [问题反馈](https://github.com/yelog/antdv-next-admin/issues) · [MIT License](https://github.com/yelog/antdv-next-admin/blob/main/LICENSE)
