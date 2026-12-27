# 维护 create-antdv-next-admin

[初始化工具](../packages/create-antdv-next-admin/README.md) 位于 `packages/create-antdv-next-admin/`，有独立的版本、可执行入口和发布清单。它与后台源码一起维护，使用者无需安装后台仓库或 Git。

## 两种入口

- `npm create antdv-next-admin` 通过 npm 查找同名的 `create-antdv-next-admin` 可执行文件。工具从包内读取模板，在当前目录下默认创建 `my-admin`。指定 `@latest` 可要求 npm 使用最新版本，指定 `@0.2.0` 可复用已发布的特定版本。[npm 初始化命令说明](https://docs.npmjs.com/cli/v10/commands/npm-init/)
- `npm run create` 从当前检出目录读取模板，交互默认路径为 `../my-admin`。这个入口可用于调试尚未发布的修改，原仓库无需安装依赖。

两种入口共用 `cli.mjs` 和 `project.mjs`。调整参数、模板组合或裁剪规则时，请同时更新包的 README、主仓快速开始和文档站的四语快速上手。

## 打包与验收

在仓库根目录执行，建议使用 Node.js 22.18+ LTS。`npm ci` 用于运行生成器和单元测试，单独打包无需安装依赖。

```bash
npm ci
npm run test:create
npm run pack:create
```

`test:create` 覆盖模板选择、依赖裁剪、目录保护和生成业务页。它会启动仅监听本机的临时 npm 源，在独立缓存下通过真实的 `npm create` 验证打包结果。`npm run test:build` 包含这些测试。

`pack:create` 进入独立工具目录执行 `npm pack`。`prepack` 从当前工作区构建 `dist/template.json`，再将模板、命令行程序、说明和许可证打包到 `packages/create-antdv-next-admin/dist/`。每次打包都会重建模板。生成的项目包含 `.gitignore`、按选项裁剪的 `package-lock.json` 和新生成的环境配置。将模板作为数据打包可以保留 [npm 默认排除的锁文件](https://docs.npmjs.com/cli/v10/configuring-npm/package-json/#files)。

如需离线试用初始化工具，在仓库根目录执行以下命令。示例中的版本号应与本次产物一致。新项目安装依赖时仍需 npm 缓存或网络连接。

```bash
npm exec --yes --offline --package=./packages/create-antdv-next-admin/dist/create-antdv-next-admin-0.2.0.tgz -- create-antdv-next-admin ../my-admin --template starter
cd ../my-admin
npm ci
npm run type-check
npm run build
```

## 发布到 npm

1. 在 `packages/create-antdv-next-admin/package.json` 中确定本次版本号。模板内容更新也需要发布新版本。发布前从干净的源码检出执行上面的验收与打包命令。
2. 检查 `template.mjs` 选择的文件和 `dist/template.json`。模板包含 `src/`、`mock/`、`server/` 下匹配的源文件，以及指定的文档、测试和 Skill。请确认其中没有本地增加的业务页面、真实数据或私有配置。打包清单不会展开 JSON 内部的文件。
3. 在仓库根目录检查发布账号、仓库和包内容。以下命令只预览发布。

```bash
npm whoami --registry=https://registry.npmjs.org/
npm publish ./packages/create-antdv-next-admin/dist/create-antdv-next-admin-0.2.0.tgz --access public --registry=https://registry.npmjs.org/ --dry-run
```

4. 确认要公开发布后，去掉最后的 `--dry-run`，发布同一份已验收的压缩包。请勿在主仓根目录直接运行不带包路径的 `npm publish`。
5. 发布后，在空白工作目录下执行 `npm create antdv-next-admin@latest my-admin -- --template starter`，验证公共 npm 源可以获取该版本并创建项目。
