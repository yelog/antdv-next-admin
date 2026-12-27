# 从分页接口生成业务页

有本地 OpenAPI 3 JSON 时，开发者或 AI 编程助手可以直接运行 CLI，无需启动开发服务或登录。只有分页响应样例，或希望在界面中调整字段时，在项目根目录运行 `npm run dev`，登录后打开 [页面生成器](http://localhost:3000/examples/generator)。端口有变化时，在当前站点访问 `/examples/generator`。两种方式共用字段识别、配置校验和源码生成逻辑。

- **已有仓库**　使用 `npm run dev`。原仓库的 `npm run dev:starter` 会隐藏示例中心和生成器，生成的业务页仍可用。
- **独立项目**　用 `npm create antdv-next-admin@latest my-admin -- --template starter` 创建。也可以在原仓库运行 `npm run create -- ../my-admin --template starter`。进入新目录后运行 `npm ci` 和 `npm run dev`。独立 Starter 仅在开发时展示生成器。默认启用本地 Mock，界面默认中文，可在初始化时加 `--i18n` 开启四语。加 `--no-mock` 时请先[接入真实后端](integration.md)再登录。Minimal 不含生成器。

## 用 CLI 或 AI 助手从 OpenAPI 创建页面

此入口适用于原仓库和用 0.2.0 及以上版本初始化的 Starter、Full。用 0.1.1 创建的项目仍需先用页面下载配置。请在安装依赖后的项目根目录运行以下命令。请只使用脱敏的本地文件。配置和 Mock 可能包含样例数据，检查后再分享终端输出或提交代码。

```bash
npm run generate:page -- --openapi src/views/examples/generator/orders-openapi.json --path /orders --name order --dry-run
```

命令会预览只读页面 `/system/order`、查看权限 `system.order.view` 和待创建文件。默认行为与 `--dry-run` 一致。即使 OpenAPI 还包含写接口，也不会自动启用增删改。确认映射正确后，将 `--dry-run` 换成 `--write` 创建文件。

- `--path` 指定静态 GET 路径，可以填写 `/orders` 或样例原路径 `/api/orders`。请求层已有 `/api` 前缀。找不到路径时，CLI 会列出文档内可选的 GET 路径。
- `--name` 指定路由短名，例如 `order` 或 `sales-order`。默认菜单名使用短名，权限前缀为 `system.<短名>`。
- 如未自动识别主键，用 `--key sku` 指定必填且唯一的顶层字符串或安全整数。数组默认跳过，嵌套对象按字段展开。

需要修改菜单、权限、查询字段或多语言标签时，用 `--print-config` 获取建议配置。使用 `--silent` 让标准输出只包含 JSON。CLI 不会在这个模式下创建文件。如果使用 shell 的 `>` 保存配置，务必指定一个新文件名，以免覆盖已有配置。

```bash
npm run --silent generate:page -- --openapi src/views/examples/generator/orders-openapi.json --path /orders --name order --print-config > order.json
# 编辑 order.json，核对字段、权限和四语标签后，预览并写入
npm run generate:page -- order.json --dry-run
npm run generate:page -- order.json --write
npm run test:unit:run -- tests/unit/order-generated.spec.ts
npm run type-check
npm run lint
```

直接从 OpenAPI 写入和编辑配置后写入二选一。生成后重启开发服务，为验收账号授予 `system.order.view`，访问 `/system/order` 检查列表与状态筛选。使用样例 Mock 时，筛选 `paid` 后只显示 `SO-101`。真实业务要确认请求层成功码、分页字段和权限映射，详见[接入指南](integration.md)。

可将下面的任务交给编程助手。

> 读取本地 src/views/examples/generator/orders-openapi.json，使用项目生成器预览 /orders 接口的只读 order 页面。检查主键、分页起点、跳过的字段、筛选、菜单和权限，先给我展示待创建文件。确认后写入，运行生成的单测、类型检查和 lint。已有文件发生冲突时保留手写代码。

## 试用订单接口

点击「试用订单 OpenAPI」，页面会载入[本地样例](../src/views/examples/generator/orders-openapi.json)。可以在「选择 GET 路径」中切换接口，再点「识别字段」。每次重新识别都会重置映射并回到只读模式。

| GET 路径 | 分页与字段 | 预期结果 |
| --- | --- | --- |
| `/orders` | `page=1&size=20`，列表在 `data.records`，总数在 `data.total` | `customer.name` 映射为 `customer_name`，`amount` 显示金额，`note` 可为空，勾选「仅显示数组数量」后可看到 `lines_count` 分别为 1 和 0 |
| `/returns` | 列表和总数位于根对象的 `rows`、`total` | 从 schema 提取状态枚举和日期格式。切换接口后按需修改路由名、菜单名和权限前缀 |

也可以直接粘贴一份响应。下面的样例使用从 0 开始的页码。

```json
{
  "page": 0,
  "size": 20,
  "rows": [
    { "id": 1, "buyer": { "name": "A" }, "amount": 120, "note": null },
    { "id": 2, "buyer": { "name": "B" }, "amount": 90 }
  ],
  "total": 2
}
```

**只使用脱敏数据。** 解析在浏览器本地进行。纳入的样例值会保存在下载的 JSON 中。启用 Mock 时，样例还会出现在源码预览、命令行输出和 Mock 中。发布静态 Demo 后，访客也能读取这些数据。

## 核对字段和权限

1. **接口和分页**　路由名用小写字母开头，可含数字和短横线。接口路径填写 `/orders`，省略请求层已有的 `/api`。检查响应层级、列表、筛选后的记录总数、页码和每页条数参数。起始页可选 0 或 1，每页默认条数为 1 至 1000。接口返回的当前页不一定是起始页。
2. **主键和字段**　主键必须是稳定、唯一、非空的顶层字符串或安全整数，不能缺省。取消字段名前的勾选会从下载配置和样例行中剔除该字段。关闭「显示」只隐藏列，字段仍可参与搜索或编辑。按「编辑语言」核对中、英、日、韩四套菜单和字段名。生成器会建议使用简短的字段描述或原始路径，翻译需要自行核对。
3. **展示与搜索**　可选择日期、日期时间、金额或图片等展示方式。字符串和数字可以配置逗号分隔的枚举，或选择字典编码，例如 `order_status`。确认字典值与接口数据一致。查询参数留空即不搜索，填入 `q` 可将页面的 `name` 映射为接口的 `q`。OpenAPI 中同名的查询参数会自动带入，仍需复核。
4. **权限与写入**　默认只读，路由使用 `<权限前缀>.view`。只有后端支持集合路径的 POST、记录路径的 PUT 和 DELETE，且权限分别对应 `.create`、`.edit`、`.delete` 时，才勾选写入并选定可编辑字段。仅提交选中的顶层非主键标量，嵌套字段只读。可空字段清空后提交 `null`，仅可缺省的字段清空后省略，其余字段必填。每次操作都需服务端校验权限。

### 识别范围

- 响应根对象或 `data` 内需要至少一条对象记录和非负整数总数。常见组合包括 `items/count`、`records/total`、`rows/total`、`content/totalElements`。最后一组默认建议从第 0 页开始。
- 字段支持字符串、有限数字、布尔值、`null` 和缺失值。嵌套对象可展开至六段路径，数组、空对象、超深结构和类型冲突的字段会列入跳过清单。字段名以英文字母开头，只含字母、数字和下划线，不能使用对象原型属性名。
- 数组默认跳过。勾选「仅显示数组数量」后，生成页读取 `lines.length` 等长度，数量列只读且不能筛选。空数组显示 0，缺失或为 `null` 时显示空值。配置只保存长度，Mock 以相同数量的 `null` 占位。单个样例数组超过 10,000 项时不能启用数量列。
- OpenAPI 读取静态 GET 路径的 200 响应中 `application/json` 的 `example` 或简单 `schema`。支持文档内的 `schemas`、`responses` 和 `parameters` 引用，可提取枚举、格式、描述及可空信息。外部引用、组合 schema、路径变量、数组编辑、部分写入和自定义业务动作需要手工适配。

## 预览和写入

检查「列表预览」和每份源码后点击「下载配置」。在项目根目录运行以下命令，将文件路径换成下载的配置。也可以直接使用下方自带的[设备别名配置](../src/views/examples/generator/asset-alias.json)试跑完整增删改查。原始分页响应需先通过页面转换成配置。

```bash
npm run generate:page -- src/views/examples/generator/asset-alias.json
npm run generate:page -- src/views/examples/generator/asset-alias.json --write
```

第一条只预览，第二条创建文件。CLI 使用项目内的 oxfmt，建议使用 Node.js 22.18+ 或更新的 LTS 版本。遇到已有文件时会报告相同内容或首处差异并停止，也会检查已有业务 Mock 的接口路径冲突。后续改动直接编辑源码，CLI 不会覆盖或合并现有文件。

| 设备别名示例的输出 | 用途 |
| --- | --- |
| `src/views/system/asset-alias/index.vue` | ProTable、搜索、分页，以及已确认的表单和按钮权限 |
| `src/views/system/asset-alias/module.ts` | 注册懒加载路由、查看权限和四语文案 |
| `src/api/asset-alias.ts` | 行类型、分页与字段转换、读写请求 |
| `tests/unit/asset-alias-generated.spec.ts` | 验证分页、筛选参数和启用的写入请求 |
| `mock/modules/asset-alias.ts` | 启用 Mock 时生成，保存映射和种子数据 |
| `mock/handlers/asset-alias.mock.ts` | 启用 Mock 时生成，注册开发端点 |

[业务路由](../src/router/modules.ts)会自动发现新增模块。启用 Mock 时共生成六个文件，重启开发服务加载新端点。以 `--no-mock` 初始化的项目只生成前四个文件，通过 Vitest 模拟请求层验证 API 映射，单元测试不会连接真实服务。

## 验收设备别名示例

写入上面的设备别名配置后运行以下命令。其他业务请替换测试文件和页面地址。

```bash
npm run test:unit:run -- tests/unit/asset-alias-generated.spec.ts
npm run type-check
npm run lint
npm run dev
```

使用管理员打开 `/system/asset-alias`。本地 Mock 每页两条，筛选 `active` 后总数为 3，第二页只有 `gamma`，按名称搜索 `zero-match` 后总数为 0。重置后创建 `epsilon`、改为 `inactive` 再删除，每步重新查询确认。仅授予 `system.assetAlias.view` 的测试账号应能访问列表且看不到写入按钮。内置普通账号没有该业务权限。

原仓库也可运行 `npm run build:demo && npm run preview`，在静态 Demo 中重复检查。独立 Starter 不含静态 Demo。按项目启用的语言核对菜单、表头和表单。接入真实接口后，另行验证授权、筛选总数、写入失败和重试。
