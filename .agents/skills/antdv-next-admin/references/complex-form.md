# 复杂表单

先对照 `src/types/pro.ts` 的 `ProFormItem` 与当前接口类型，将每个字段的显示条件、初值、校验和提交规则分开列明。现有用户管理弹窗可参考 `src/views/system/user/index.vue`。

1. **打开与回填**。使用 `useCrudFormSession` 的 `openCreate` 和 `openEdit` 开始新会话。把 `sessionKey` 和 `initialValues` 传给 `ProFormModal`，关闭时调用 `close`，在 `closed` 事件中调用 `finishClose`。不要在编辑时直接修改列表行。
2. **联动与校验**。`hidden(values)` 控制显示。`dependencies` 配合 `rules` 会重新校验已经操作过的关联字段。上级选择变化时，按业务规则清空失效的下级值。避免在初次回填时误清空。提交时按当前条件明确筛选字段，区分省略和置为 `null`。
3. **远程检索**。`select` 和 `treeSelect` 可设置 `searchMode: 'remote'` 与 `remoteSearch(keyword)`，返回 `ProFormOption[]`。复用 `ProForm/selectSearch.ts` 对旧结果的处理。保留编辑时已选项的标签，核对清空输入、无结果和请求失败。
4. **分步提交**。需要多步时使用 `ProStepForm`。在 `next` 回调校验当前步骤，通过后更新步骤索引。返回上一步保留输入。最终提交时检查操作权限，阻止重复请求。
5. **保存结果**。失败时保留表单以便重试。创建成功调用表格 `reload()` 回第一页，编辑后调用 `refreshWithResult()` 检查当前页刷新结果。区分写入失败和写入成功但刷新失败，避免重复保存。

用“编辑 → 取消 → 新建”检查旧选项和校验提示是否残留。快速切换关联条件，模拟失败后重试，核对请求只包含预期字段。按[验收清单](verify.md)运行相关测试。
