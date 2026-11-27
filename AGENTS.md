# Cent Double 代码偏好

- 每次功能更改后，提交一次git
- 采取前端开发的最佳实践，进行代码组织和分布

## 找得到，读的少，不牵连

- 按功能组织代码，用业务名称给文件和函数命名。一个改动应当能从功能入口找到对应的规则和用例。调整目录时同步更新导入、测试入口和开发文档。
- 优先复用现有代码。单处使用的逻辑就近写，共用的规则集中维护。纯转发函数或只有一处使用的常量可以并回调用处。
- 基础 UI 组件及其样式放在 `src/app/components/ui/`，例如按钮、文本框和 Dialog。基础 UI 只负责通用展示与交互，业务逻辑放在功能组件中。
- 在 `src/app/components/` 中按功能组合基础 UI，再在 `src/app/pages/` 中组合功能组件形成完整页面。设置二级页及其组件放在 `src/app/components/settings/`。
- 弹窗布局 `PopupLayout` 和弹窗挂载点可以放在 `src/app/` 中，复用 `src/app/components/ui/` 中的底层 Dialog 组件与样式。

## 前端与账本

- 使用 pnpm、React、TypeScript 和 Tailwind CSS。文案通过 `useIntl` 读取，图标使用 Lucide Icons。
- 页面通过 Ledger Store 使用 `app` 的账本接口。`useLedger()` 提供账本状态和操作，`useBookMeta(type)` 按分类读取元数据，交易通过查询读取。页面脚本用同一账本实例的 `window.centDouble.queryTransactions()`。表单状态就近管理，本机偏好用 Zustand 的 `usePreference`，同步调试日志只保留在内存。
- `src/domain/` 只放 `data` 和 `app` 都使用的数据类型与校验，每种类型一个文件。专用类型跟随各自模块。界面默认值和操作放在 `src/app/store/`，Repository 按分类和 key 读写、同步原始 JSON。账本数据以各账本的 IndexedDB 为准。
- 新建、编辑和删除交易都写操作日志，由投影器更新 `transactions`。工作投影用于查询和展示。

## 按改动查文档

- 改目录、页面入口或定位用例时，读 [开发导航](docs/development.md)。
- 改交易字段、IndexedDB 表或远端同步格式时，读 [数据契约](docs/transaction-data-model.md)。
- 改用户行为或验收条件时，读 [需求文档](docs/requirements.md)。
