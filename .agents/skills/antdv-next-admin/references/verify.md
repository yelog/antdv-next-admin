# 按影响范围验证

在项目根目录核对 `package.json` 与已有测试，选择覆盖本次改动的命令。先运行最小回归，再运行通用检查。

```bash
# 生成 order 后，替换为本次实际业务短名
npm run test:unit:run -- tests/unit/order-generated.spec.ts
# 改动 ProTable 搜索时
npm run test:unit:run -- tests/unit/pro-table-search.spec.ts tests/unit/pro-table-request.spec.ts
# 改动表单会话或校验时
npm run test:unit:run -- tests/unit/crud-form-session.spec.ts tests/unit/pro-form-rules.spec.ts
```

通用检查为 `npm run test:unit:run`、`npm run type-check`、`npm run lint` 和 `npm run build`。原仓库另有 `npm run test:build` 与 `npm run test:e2e`，独立模板不自带这两条命令。Full 启用 Mock 时可运行 `npm run build:demo && npm run preview` 验收静态 Demo。

- **路由与角色**。未登录直接访问业务地址，登录后回到原路径并保留查询和片段，刷新后页面可用。用有查看权限的只读身份核对列表与写按钮，再用无查看权限的身份核对菜单和直达链接。默认 Mock 的 `user` 没有新业务权限，不能代替该业务的只读身份。
- **查询与展示**。核对第一页、翻页、筛选总数、空结果、重置、窄屏和已启用语言。静态 Demo 与开发 Mock 均存在时分别验收。生成页单测模拟请求层，不能证明真实 API 已接通。
- **表单与写入**。只在任务授权的测试环境验证实际写操作。检查编辑回填、取消再新建、提交失败后重试和成功后刷新。后端负责每次请求的授权。
- **结果**。给出改动文件、执行命令和实际结果。区分未运行、被阻塞和已通过，说明仍需真实接口或账号验证的内容。不要以降低并发、跳过断言或固定延时替代故障定位。
