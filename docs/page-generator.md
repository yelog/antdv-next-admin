# 从分页接口生成业务页

运行 `npm run dev`，登录后打开「示例中心 → 快速开始 → 页面生成器」或 `/examples/generator`。它把一份本地样例转换成能直接修改的 Vue 和 TypeScript 源码。生成器界面只在完整版本中提供，生成的业务模块可以同时运行在 Starter 和完整版本。

## 先试设备别名

仓库已附带[脱敏配置](../src/views/examples/generator/asset-alias.json)。在仓库根目录运行第一条命令检查路由、权限、请求、文件名和代码。需要在当前项目实际创建示例业务时再运行第二条。

```bash
npm run generate:page -- src/views/examples/generator/asset-alias.json
npm run generate:page -- src/views/examples/generator/asset-alias.json --write
```

CLI 使用项目现有的 Node.js 22.13+ 和 oxfmt。遇到已有文件会列出相同文件或首个差异行并停止，重复的业务 Mock 路径也会被拒绝。已有页面需要局部修改时，直接编辑对应源码。生成器不合并旧代码，也没有强制覆盖选项。

| 新文件 | 用途 |
| --- | --- |
| `src/views/system/asset-alias/index.vue` | ProTable 搜索、分页、表单与操作权限 |
| `src/views/system/asset-alias/module.ts` | 注册懒加载路由、查看权限和四种语言的标题、字段名 |
| `src/api/asset-alias.ts` | 请求类型、分页转换、查询参数和已确认的写入 |
| `mock/modules/asset-alias.ts` | 两种 Mock 共用的映射、枚举与种子数据 |
| `mock/handlers/asset-alias.mock.ts` | 开发服务器端点 |
| `tests/unit/asset-alias-generated.spec.ts` | 基本分页与越界空页验证 |

[业务路由](../src/router/modules.ts)和[静态 Demo](../src/mock/browser.ts)会发现新增模块。开发服务已启动时，生成后重启一次，确认新 Mock 已加载。移除未使用的样例时，先核对这六个文件中是否已有自己的改动或其他引用。

## 换成自己的接口

1. 仅粘贴脱敏数据。解析在浏览器本地完成。样例行会进入下载的 JSON、预览源码、命令行输出和 Mock，发布静态 Demo 后任何访问者都可以读取它们。
2. 路由名填写小写英文、数字与连字符，例如 `asset-alias`。接口路径填写 `/asset-aliases`，公共前缀 `/api` 由请求层添加。粘贴分页响应或 OpenAPI 3 JSON，点击「识别字段」。重新识别会清除原有映射并回到只读模式。
3. 核对 `data` 内的列表、筛选后总数、稳定主键、起始页、每页条数和请求参数名。示例将 `current/pageSize` 转成 `page/limit`，把 `data.items/count` 转回表格结果。总数必须是筛选后全部匹配行数。
4. 在「编辑语言」下拉框切换中、英、日、韩四种语言，分别填写菜单和字段名。初始值沿用原始字段名。每个查询参数留空即不搜索，填入 `q` 可把前端的 `name` 映射到后端的 `q`。字符串枚举用逗号分隔，示例的 `active,inactive` 会生成下拉选项和精确匹配。普通文本的 Mock 搜索忽略大小写。
5. 确认 `<权限前缀>.view`。只有后端同时支持集合路径上的 POST、记录路径上的 PUT 和 DELETE 时才勾选写入，并选出可编辑字段。生成页仅提交这些字段，默认必填，主键由后端产生。确认 `.create`、`.edit`、`.delete` 与真实权限一致。服务端需要独立校验每次访问。
6. 检查列表预览和六份源码，下载配置。将命令中的示例文件名换成下载的 JSON 路径，先预览再写入。接真实后端请继续阅读[接入指南](integration.md)。

以下响应可以直接粘贴，首次识别后请确认主键为 `id`、列表为 `items`、总数为 `count`。

```json
{
  "code": 200,
  "success": true,
  "message": "OK",
  "data": {
    "items": [{ "id": "a03", "name": "gamma", "state": "active" }],
    "count": 3
  }
}
```

**输入边界**　支持 `data` 下的扁平记录数组与数值总数，样例至少一行，各行字段名和类型要一致。字段值仅支持字符串、有限数字、布尔值。主键为唯一且非空的字符串或数字。OpenAPI 读取指定路径 GET 的 200 响应中 `application/json` 的 `example` 或简单 `schema`，支持文档内的 schemas 和 responses 引用。分页和写入约定需人工确认。嵌套对象、可空字段、远程引用、组合 schema、部分写入或自定义业务动作请按[业务 Skill](../.agents/skills/antdv-next-admin/SKILL.md)适配。

## 验收生成结果

```bash
npm run test:unit:run -- tests/unit/asset-alias-generated.spec.ts tests/unit/page-generator.spec.ts
npm run type-check
npm run lint
npm run dev
```

打开 `/system/asset-alias`。再运行 `npm run build:demo && npm run preview` 在静态 Demo 重复检查。部署前注意 `build:demo` 与完整生产构建共用 `dist/`。

- 每页两条，筛选 `active` 后总数为 3。第二页只显示 `gamma`。名称输入 `zero-match` 时总数为 0。
- 重置，创建 `epsilon`，修改为 `inactive` 再删除，每次重新查询确认。只读测试身份仅授予 `system.assetAlias.view`，可访问列表，且没有创建、编辑、删除入口。内置普通账号没有该业务的读取权限。
- 在四种语言下核对菜单、列名和表单。运行 `npm run test:e2e` 时，Demo 会对没有匹配 Mock 的 API 返回明确的错误。

如果只调整现有搜索项，参考[独立配置搜索](../.agents/skills/antdv-next-admin/SKILL.md#独立配置搜索)和[用户管理](../src/views/system/user/index.vue)中的 `searchFormItems`、`getUserFilters` 与 `describeFilters`，避免重建页面。
