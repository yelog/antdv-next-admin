# 用 AI 助手开发业务页面

适用于原仓库、独立 Starter 和 Full。在项目根目录使用支持读写本地代码和执行命令的编程助手。先安装依赖，提供目标页面、脱敏数据、预期行为和允许修改的范围。请勿提供真实密码、令牌或生产数据。

启用 Skill 的项目可让助手读取 `.agents/skills/antdv-next-admin/SKILL.md`，它会指向当前任务所需的指南。选择 `--no-skills` 的项目也能使用以下请求和命令。示例中的订单、用户搜索和表单任务可以分别执行。

## 1. 从 OpenAPI 新建页面

> 读取 src/views/examples/generator/orders-openapi.json，用项目生成器创建只读 order 订单页。使用 /orders，核对主键、分页、查询参数和跳过的字段，保留手写文件。生成后运行该页单测并验收状态筛选。

```bash
npm run generate:page -- --openapi src/views/examples/generator/orders-openapi.json --path /orders --name order --dry-run
```

改用 `--print-config` 并配合 `npm run --silent` 可取得 JSON，供助手校对和调整。用 `--write` 替换 `--dry-run` 才创建文件。启用 Mock 时重启开发服务，使用管理员访问 `/system/order`，筛选 `paid` 应仅有 `SO-101`。只有分页响应时可通过[可视化生成器](page-generator.md)完成字段映射。

## 2. 局部修改已有页面

> 在默认 Mock 的用户管理页，把性别筛选放到搜索首位。保留原表头和其余筛选，查询、结果摘要和导出都使用已提交的性别条件。不要将性别写进分享链接。

让助手先看 `src/views/system/user/index.vue` 的 `searchFormItems`、`getUserFilters` 和 `describeFilters`。在 `/organization/user` 用 `user@example.com` 搭配 `female` 查询应有 1 条，切换为 `male` 后为 0 条。重置后请求不含 `gender`。

## 3. 接入真实后端

> 参考 docs/examples/custom-responses.json，对照 custom 适配器检查成功码、登录令牌、权限数组和用户分页。先离线检查，列出项目需要的环境配置及仍需登录确认的内容。

自定义后端在 `.env.development.local` 中设置 `VITE_BACKEND_ADAPTER=custom`，并将 `VITE_USE_MOCK` 与 `VITE_DEMO_MODE` 设为 `false`。按[接入指南](integration.md)配置代理或 API 地址。

```bash
npm run doctor
npm run doctor -- --sample docs/examples/custom-responses.json
```

检查通过后重启开发服务，用测试账号登录并验证 `/organization/user`。使用 [ContiNew 示例](continew.md)时改用 `continew` 适配器和相应样本。离线样本通过仅说明字段可映射。

## 4. 实现复杂表单

> 在业务表单中按已提供的部门和成员接口实现联动。切换部门时清空不再适用的成员。支持远程搜索，保留编辑时已有的选项，提交失败后允许重试。先列出字段映射，未提供的接口不要猜测。

提供具体页面和接口契约。让助手参考用户管理页的 `ProFormModal` 和 `useCrudFormSession`。验证快速切换、编辑后取消再新建、空结果、保存失败及重试，并运行表单相关单测。

## 5. 排查接口或权限问题

> 订单页面的 GET /orders 返回 HTTP 200，表格却没有数据。先只读排查运行模式、业务成功码、分页映射与权限，找到第一个不符合预期的环节。说明证据和待验证项，保留原有权限检查。

先运行 `npm run doctor`。查看脱敏响应和 `src/api/order.ts` 的 `loadRows`，核对 `data.records` 和 `data.total`。只有需要对已配置后端发起一次匿名 GET 时才使用 `npm run doctor -- --probe`。该命令检查当前用户接口，订单接口需单独验证。

## 6. 验收交付

> 验收此次订单页改动。检查登录回跳、只读与无权限两类账号、筛选翻页、空结果和刷新。执行项目可用的测试与构建，报告通过项、失败项和没有验证的场景，不修改无关代码。

```bash
npm run test:unit:run -- tests/unit/order-generated.spec.ts
npm run type-check
npm run lint
npm run build
```

将测试路径替换成实际生成的模块。原仓库可追加 `npm run test:build` 和 `npm run test:e2e`。独立项目按自身 `package.json` 选择命令。单元测试不会访问真实订单接口。若缺少只读测试账号，应明确说明尚未验证该场景。
