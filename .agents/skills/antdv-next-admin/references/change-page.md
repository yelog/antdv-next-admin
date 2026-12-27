# 局部修改已有页面

先读目标页面和调用的 API。生成模块的入口位于 `src/views/system/<slug>/index.vue`、`module.ts`、`src/api/<slug>.ts` 和 `tests/unit/<slug>-generated.spec.ts`。直接编辑源码，保留手写业务逻辑，不重复执行生成写入。

- 列表新增字段时，核对行类型、嵌套映射、缺省值、空值和列展示。需要编辑时再加默认值、回填和写入映射。
- 在 `src/api/` 复用 `@/utils/request`。核对适配后的响应结构与 `src/types/pro.ts`，将列表和筛选后的总数转换成 `{ data, total, success }`。保留稳定的行主键，查询失败时不要返回成功的空列表。
- 按权限控制菜单、入口和处理函数。使用 `usePermission().can`、`v-permission` 或 `PermissionButton`。使用已有权限码，不根据接口名称猜测授权。
- 生成模块的翻译在 `module.ts`，内置页面的翻译在 `src/locales/`。只补充本次功能涉及的文案。
- 新增接口参数时，同步检查后端与项目中实际存在的 Mock。生成模块使用 `mock/modules/<slug>.ts` 和 `mock/handlers/<slug>.mock.ts`。内置页面使用 `mock/handlers/`，静态 Demo 另有 `src/mock/browser.ts`。

## 独立配置搜索

用户管理页位于 `src/views/system/user/index.vue`。使用 `search.formItems` 按数组顺序展示筛选条件。指定后会接管从 `columns` 的 `search: true` 自动生成搜索项的流程，保留已有搜索项及其可见条件。[Issue #4](https://github.com/yelog/antdv-next-admin/issues/4)

例如，在默认 Mock 下给搜索栏加性别，保留表头。在现有 `searchFormItems` 数组的指定位置插入以下项。

```ts
{ name: 'genderFilter', label: $t('user.gender'), type: 'select', options: genderOptions.value }
```

在 `getUserFilters` 返回值中将字段转成后端参数。列表与导出共用这个函数，筛选摘要在 `describeFilters` 中维护。

```ts
gender:
  params.genderFilter === 'male' || params.genderFilter === 'female'
    ? params.genderFilter
    : undefined,
```

不要自动将新字段加入可分享的 URL。真实后端需确认是否支持性别查询。例如 ContiNew 示例使用独立的 `users.query`，不支持此条件。

用 Mock 管理员访问 `/organization/user`，展开搜索并确认表头不变。以 `user@example.com` 搭配 `female` 应查到 `user` 一行，改选 `male` 后总数为 0。重置后回到第一页，查询不再携带 `gender`。
