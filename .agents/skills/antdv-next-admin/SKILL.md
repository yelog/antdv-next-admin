---
name: antdv-next-admin
description: 在 Antdv Next Admin 中从 OpenAPI 或分页响应新建业务页，修改已有 CRUD 和 ProTable 搜索，适配真实后端，实现联动表单，排查请求与权限问题，或执行交付验收。
---

# Antdv Next Admin 业务开发

从项目根目录开始。读取 [项目约定](../../../AGENTS.md) 与 `package.json`，确认当前模板、可用命令、启用的语言和 Mock。只读取本次任务涉及的指南。用户可直接使用 [六类任务示例](../../../docs/ai-workflows.md)。

| 任务 | 按需读取 | 首先核对 |
| --- | --- | --- |
| 新建列表或 CRUD | [页面生成与验收](../../../docs/page-generator.md) | GET 路径、主键、分页、权限和样本是否脱敏 |
| 修改现有页面、独立配置搜索 | [局部修改与搜索](references/change-page.md) | 当前页面、字段、请求参数和不应改变的行为 |
| 对接真实后端 | [后端接入](../../../docs/integration.md)，使用 ContiNew 时另读[适配示例](../../../docs/continew.md) | 适配器、成功码、登录、当前用户、字典和用户分页 |
| 复杂表单 | [表单与交互](references/complex-form.md) | 新建默认值、编辑回填、联动约束和提交字段 |
| 排查问题 | [故障定位](references/troubleshooting.md) | 最短复现、运行模式、请求结果和首个不符合预期的环节 |
| 交付验收 | [按影响范围验证](references/verify.md) | 回归用例、测试身份、验证环境和未覆盖项 |

## 新建页面的最短路径

本地 OpenAPI 3 文件可直接走 CLI。将示例中的文件、GET 路径和路由短名替换为实际值。

```bash
npm run generate:page -- --openapi src/views/examples/generator/orders-openapi.json --path /orders --name order --dry-run
```

1. 用 `--print-config` 替换 `--dry-run`，配合 `npm run --silent` 获取 JSON。核对 `key`、起始页、筛选、`skipped`、四语标签和权限。只有分页响应时，从开发版 `/examples/generator` 导出配置。需修改映射时先编辑配置，再执行 `npm run generate:page -- <配置.json> --dry-run`。
2. 只读是默认值。只有在已知 POST、PUT、DELETE 的载荷和权限时才启用对应的 CRUD 配置。仅确认部分操作时，保留只读生成结果，按实际需求手工补充已确认的动作。
3. 任务包含创建文件时，核对预览后用 `--write` 替换 `--dry-run`。已存在文件时保留用户改动并走局部修改流程。`src/router/modules.ts` 自动发现 `src/views/system/<slug>/module.ts`，无需再手写重复路由。
4. 按[验收清单](references/verify.md)确认请求参数、列表、权限及本次涉及的写入。授权由后端执行。不要把真实凭据、个人数据或未脱敏接口响应粘贴到提示、生成配置或测试中。

维护者可用[配对试用题](references/trial.md)评估首次交付结果。
