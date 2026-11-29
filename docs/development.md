# 代码导航与用例

[应用入口](../src/main.tsx)创建当前账本的 [Repository](../src/data/repository.ts)，将同一实例提供给 [React](../src/app/store/ledger.tsx) 和 `window.app` 的只读接口。`data` 和 `app` 共用的类型与校验放在 [`src/domain/`](../src/domain/)。专用类型跟随各自模块。

## 目录分组

```text
src/
  sw.ts                       Service Worker、静态资源预缓存和离线导航
  main.tsx                    启动账本数据源、挂载 React
  app/                        React 界面、页面组合和弹窗
    app.tsx                   组合页面和弹窗
    style.css                 全局样式与主题
    pages/                    流水、分析、搜索、交易编辑和设置的页面入口
    locale/                   界面翻译与格式化
    store/                    账本入口、前端元数据类型、界面默认值、本机偏好和同步日志
    analysis/                 分析周期选择、视图编辑和排序
    widget/                   小组件卡片、ECharts 渲染与脚本运行
    report/                   统计块的展示
    accounts/                 通用的账户名称和图标
    layout/                   应用布局和导航
      popup-layout.tsx        弹窗宿主、布局和子弹窗访问
    components/               通用控件与各功能组件
      ui/                     基础 Dialog 与展示样式
      confirm-dialog.tsx      共用的异步确认弹窗
      transactions/
        editor/               快捷录入控件和高级分录表单
        timeline/             流水、行展示、交易预览及展示规则
        posting-list.tsx      共用的分录列表
      settings/
        book-settings.tsx     账本、主货币与语言选择
        accounts/             账户管理与图标选择
        ledger-widgets/       流水管理、小组件展示与筛选
        sync/                 连接表单与同步日志
        widgets/              小组件脚本编辑与示例
  domain/                     共享数据类型、格式校验和账务规则，每种类型一个文件
  data/
    repository.ts             按业务分组的账本读写接口、订阅和跨页面通知
    ledger/                   预设账户落库、远端事件格式、事件压缩和投影
    storage/                  本机账本接口、IndexedDB 表、索引和原始元数据分组
    sync/                     分块同步、版本确认和 WebDAV
  reports/                    日期范围、交易筛选、金额和图表计算
```

流水小组件和分析视图使用 `src/reports/` 计算当前筛选结果，图表由 `src/app/widget/` 渲染。借贷校验在 [交易领域模块](../src/domain/transaction.ts)，事件投影在 [数据层](../src/data/ledger/projection.ts)。根目录的 `test/` 提供共享测试设施和交易样本。

## 从改动找代码

| 要改什么 | 先看哪里 | 用例从哪里找 |
| --- | --- | --- |
| 启动、切换账本与挂载页面 API | [应用入口](../src/main.tsx)、[Repository](../src/data/repository.ts) | 下方「本机浏览器验收」 |
| 账本订阅、跨标签页通知 | [账本 Store](../src/app/store/ledger.tsx)、[Repository](../src/data/repository.ts) | [Repository 用例](../src/data/repository.test.mjs) |
| 按分类读取、订阅与同步元数据 | [账本 Store](../src/app/store/ledger.tsx)、[原始分组](../src/data/storage/meta.ts)、[同步下载](../src/data/sync/download.ts) | [Repository 用例](../src/data/repository.test.mjs)、[同步用例](../src/data/sync/sync.test.mjs) |
| 交易字段、金额精度、逐币种平衡 | [交易](../src/domain/transaction.ts)、[分录](../src/domain/posting.ts)、[交易操作](../src/domain/transaction-action.ts) | [账务用例](../src/data/ledger/ledger.test.mjs) |
| 编辑、删除、关联交易的正式下标 | [投影](../src/data/ledger/projection.ts) | [账务用例](../src/data/ledger/ledger.test.mjs) |
| 远端事件格式、连续编辑压缩 | [远端事件](../src/data/ledger/remote-event.ts)、[事件压缩](../src/data/ledger/events.ts) | [账务用例](../src/data/ledger/ledger.test.mjs) |
| 本机保存、IndexedDB 表和事务 | [IndexedDB 实现](../src/data/storage/indexeddb.ts) | 下方「本机浏览器验收」 |
| 流水分页、筛选、旧账本升级 | [查询参数](../src/domain/transaction-query.ts)、[交易查询](../src/data/storage/transactions.ts)、[IndexedDB 升级](../src/data/storage/indexeddb.ts)、[流水查询接入](../src/app/store/ledger.tsx) | [Repository 用例](../src/data/repository.test.mjs)、下方「本机浏览器验收」 |
| 先下载什么，什么时候上传 | [同步入口](../src/data/sync/sync-book.ts) | [同步用例](../src/data/sync/sync.test.mjs) |
| 分块命名、版本检查、同版本跳过 | [分块规则](../src/data/sync/layout.ts)、[下载](../src/data/sync/download.ts) | [同步用例](../src/data/sync/sync.test.mjs) |
| 上传结果未知、412、重启后怎么确认 | [确认与回退](../src/data/sync/reconcile.ts)、[上传](../src/data/sync/upload.ts) | [同步用例](../src/data/sync/sync.test.mjs) |
| WebDAV 直连、请求头、XML 列表和签名遮蔽 | [WebDAV 适配器](../src/data/sync/webdav.ts) | 下方「本机浏览器验收」 |
| 交易录入、流水与删除操作 | [交易编辑页](../src/app/pages/transaction-editor-page.tsx)、[流水页](../src/app/pages/ledger-page.tsx)、[交易操作](../src/app/app.tsx) | 下方「本机浏览器验收」 |
| 交易搜索 | [搜索页](../src/app/pages/search-page.tsx) | 下方「本机浏览器验收」 |
| 流水虚拟滚动与交易预览 | [流水面板](../src/app/components/transactions/timeline/transaction-panel.tsx)、[预览弹窗](../src/app/components/transactions/timeline/transaction-preview.tsx)、[布局样式](../src/app/layout/workspace-layout.css) | 下方「本机浏览器验收」 |
| 快捷录入、新建模式和账户、标签选项 | [快捷录入表单](../src/app/components/transactions/editor/quick-transaction-fields.tsx)、[两阶段账户选择](../src/app/components/transactions/editor/account-category-picker.tsx)、[账户 Store](../src/app/store/accounts.ts)、[标签 Store](../src/app/store/tags.ts) | [账户分组用例](../src/app/components/transactions/editor/account-category-groups.test.mjs)、[账务用例](../src/data/ledger/ledger.test.mjs) |
| 交易时间选择与本机图片附件 | [时间选择](../src/app/components/transactions/editor/transaction-time-field.tsx)、[附件组件](../src/app/components/transactions/transaction-attachments.tsx)、[图片准备及校验](../src/data/storage/attachments.ts)、[附件类型](../src/domain/attachment.ts) | [时间用例](../src/app/components/transactions/editor/transaction-time.test.mjs)、[图片存储用例](../src/data/storage/attachments.test.mjs)、下方「本机浏览器验收」 |
| 父子账户、预设、账户同步与筛选 | [账户类型与校验](../src/domain/account.ts)、[账户管理](../src/app/components/settings/accounts/account-management.tsx)、[元数据同步](../src/data/sync/metadata-sync.ts) | [账务用例](../src/data/ledger/ledger.test.mjs)、[同步用例](../src/data/sync/sync.test.mjs) |
| 小组件卡片与图表 | [卡片入口](../src/app/widget/widget-card.tsx)、[脚本输出校验](../src/app/store/widget-output.ts)、[ECharts 渲染](../src/app/widget/echarts-chart.tsx)、[收支趋势脚本](../src/app/store/widget-defaults/cashflow-trend.js) | [图表用例](../src/reports/chart.test.mjs) |
| 小组件脚本、默认源码与同步 | [脚本定义、默认源码与恢复](../src/app/store/widget.ts)、[脚本头与权限校验](../src/app/store/widget-script.ts)、[元数据合并](../src/data/sync/metadata-sync.ts)、[脚本运行与联网](../src/app/widget/script-runtime.ts) | [图表用例](../src/reports/chart.test.mjs)、[同步用例](../src/data/sync/sync.test.mjs) |
| 小组件授权与撤销 | [权限复选框](../src/app/components/settings/widgets/widget-permissions.tsx)、[本机偏好](../src/app/store/preference.ts)、[卡片运行入口](../src/app/widget/script-widget.tsx) | [图表用例](../src/reports/chart.test.mjs)、下方「本机浏览器验收」 |
| 费用、收入按币种合计和冲减 | [账户合计规则](../src/reports/account-totals.ts) | [统计用例](../src/reports/chart.test.mjs) |
| 流水小组件的选择、启用和日期筛选 | [流水管理](../src/app/components/settings/ledger-widgets/ledger-widget-management.tsx)、[筛选](../src/app/components/settings/ledger-widgets/ledger-widget-filters.ts)、[本机偏好](../src/app/store/preference.ts) | [流水小组件用例](../src/app/components/settings/ledger-widgets/ledger-widgets.test.mjs) |
| 流水页快捷同步 | [同步按钮](../src/app/components/transactions/timeline/ledger-sync-button.tsx)、[同步入口](../src/data/repository.ts) | 下方「本机浏览器验收」 |
| 分析视图默认值、保存、排序和日期范围 | [分析 Store](../src/app/store/analysis.ts)、[周期计算](../src/reports/analysis-periods.ts) | [分析用例](../src/reports/analysis-periods.test.mjs)、[同步用例](../src/data/sync/sync.test.mjs) |
| 复用筛选字段、列表排序和统计 | [交易筛选](../src/app/components/transaction-filters.tsx)、[可排序列表](../src/app/components/sortable-list.tsx)、[共享统计](../src/reports/report-data.ts) | [分析用例](../src/reports/analysis-periods.test.mjs) |
| 数字键盘与金额输入 | [数字键盘](../src/app/components/numeric-keypad.tsx)、[交易编辑页](../src/app/pages/transaction-editor-page.tsx) | 下方「本机浏览器验收」 |
| 设置二级页、地址、凭据和同步日志 | [设置页](../src/app/pages/settings-page.tsx)、[连接面板](../src/app/components/settings/sync/connection-panel.tsx)、[日志面板](../src/app/components/settings/sync/sync-log-panel.tsx) | 下方「本机浏览器验收」 |
| 同步配置的本机保存与恢复 | [偏好 Store](../src/app/store/preference.ts)、[连接表单](../src/app/components/settings/sync/connection-panel.tsx) | [偏好持久化用例](../src/app/store/preference.test.mjs) |
| 弹窗的层级、返回、遮罩与响应式布局 | [弹窗栈](../src/app/store/dialogs.ts)、[布局与宿主](../src/app/layout/popup-layout.tsx)、[基础 Dialog](../src/app/components/ui/dialog.tsx)、[弹窗样式](../src/app/components/ui/dialog.css) | [弹窗会话用例](../src/app/store/dialogs.test.mjs)、下方「本机浏览器验收」 |
| 手机底栏、桌面侧栏与账户流水跳转 | [导航](../src/app/layout/workspace-navigation.tsx)、[工作区状态](../src/app/store/workspace.ts)、[Grid Layout](../src/app/layout/workspace-layout.tsx)、[布局样式](../src/app/layout/workspace-layout.css) | [工作区用例](../src/app/store/workspace.test.mjs)、下方「本机浏览器验收」 |
| 切换账本、本机偏好、翻译 | [账本设置](../src/app/components/settings/book-settings.tsx)、[偏好 store](../src/app/store/preference.ts)、[locale](../src/app/locale/index.ts) | 下方「本机浏览器验收」 |

页面共用一个 Grid Layout 和一套导航。窄屏时，导航以半透明方式覆盖在内容底部。到 `64rem`（默认 1024 CSS 像素）时，同一个导航移到左侧。内容按可用宽度自然换列，当前页面、账本和连接表单保持在原实例上。

改页面组成先看 `src/app/pages/`。页面负责组合功能组件，`src/app/app.tsx` 管理当前页面并挂载唯一的 `PopupHost`。设置、搜索和交易编辑通过弹窗打开；设置二级页放在 `src/app/components/settings/`。

流水页顶部先显示小组件，再显示快捷同步和账户筛选。同步按钮使用当前账本保存的连接配置，缺少地址时打开同步设置。日期标题和交易是同一虚拟列表中的独立项。滚动由列表容器处理。流水行直接调用 `dialogs.open(TransactionPreviewDialog, { rowId })`，删除成功后将反馈写入工作区状态，面板和页面不透传预览回调。预览的编辑按钮在其上打开交易编辑器，保存或返回后恢复原预览。

日期分组、相对日期和每日收支在 [日期规则](../src/app/components/transactions/timeline/timeline-days.ts) 中维护，用例见 [日期规则用例](../src/app/components/transactions/timeline/timeline-days.test.mjs)。时间线跨天连续，全部分页读完才显示终点。每日合计通过账本查询补全当前日期范围，避免仅汇总已加载的半天记录。

「设置 → 账本」二级页可切换账本、设置主货币单位和界面语言。主货币由 [账本设置 Store](../src/app/store/book-settings.ts) 读写 `meta-book`，默认 CNY。主货币单位的显示开关放在流水管理中，由 `usePreference.ledgerShowMainCurrency` 按账本保存在本机。关闭时流水行和每日汇总仅隐藏主货币单位，其他币种仍显示单位，预览保留完整分录。

`src/app/components/` 包含可跨页面复用的控件、`transactions/` 下的交易组件和 `settings/` 下的设置组件。交易组件的样式、专用展示规则及用例与组件就近维护。数字键盘通过 `value` 和 `onChange` 编辑金额或四则算式，右侧为加减乘除，底部等号计算结果；调用方可传入输入框引用和币种小数位数。金额输入复用 `components/amount-input.tsx`，展示算式结果并支持物理键盘 Enter 或等号计算。`components/amount-expression.ts` 使用 BigInt 分数按先乘除后加减计算，只在最终结果按币种精度四舍五入；交易保存及首次切换到高级模式时也计算算式，账本仅存数值字符串。除零、不完整算式及负结果保留输入并提示错误，用例见 `components/amount-expression.test.mjs`。交易编辑器负责选择分录及其币种精度。

快捷支出／收入使用两阶段账户按钮。`account-category-groups.ts` 按有效父级分组，较深层账户在第二阶段带路径显示；归档或缺失的父级不隐藏可用子账户。`account-category-picker.tsx` 分开维护展开组与实际账户 key，选中样式只判断 key 相等，选择子账户后聚焦金额。基础按钮样式在 `components/ui/choice-chip.tsx`。「编辑」直接打开账户管理子弹窗。

快捷与高级编辑共用 `TransactionTimeField` 和 `TransactionAttachments`。时间选择器展示记录本身的当地日期时间，修改后沿用原偏移，未修改则保留原字符串。新增图片仅在编辑器内标为「待保存」；提交时将图片原图、元信息、事件及投影放在同一 IndexedDB 事务中写入，失败全部回滚。取消编辑不写入图片。附件读取通过当前 Ledger 的 `readAttachment`，交易预览复用同一附件组件；移除关联追加交易事件，保留原图。当前仅实现本机图片，未接入远端图片上传或下载，缺失副本显示占位。

简易支出／收入使用紧凑时间按钮和图片图标，与单行备注一起放在键盘上方的固定操作区。备注仍写入 `description`，通过 `form` 关联记账表单。`quickTransactionTimeLabel` 按记录当地日期与本机今天比较，当天只显示时分，其他日期显示本地化完整日期。快捷与高级模式的时间按钮均通过 `usePopup().open()` 打开全局小弹窗，时间草稿仅在子弹窗内管理；只有点击完成并通过必填校验，才通过 Promise 返回新时间；取消、返回、Esc、遮罩和浏览器后退均丢弃草稿、保留父表单原时间。父层关闭或切换账本直接取消子层，不回写草稿。图片初始仅显示添加图标，确认选择后显示数量角标，点击打开全局中号 `TransactionAttachmentDialog`，复用 `PopupLayout` 的布局、动画和返回行为；快捷与高级编辑共用该弹窗。图片的读取状态、错误和增删草稿在子层管理，完成才通过 Promise 回填图片引用和新增原图，其他关闭方式丢弃变更；读取期间阻止确认和关闭。点击缩略图通过同一弹窗栈打开原图预览，返回只关闭预览并保留图片管理与编辑器。简易模式不常驻说明文字和缩略图。

## 弹窗怎么用

[弹窗 Store](../src/app/store/dialogs.ts) 维护不持久化的 Zustand 会话栈。每次打开都有独立 ID、输入参数、父会话和 Promise；同一种弹窗可以打开多次。`defineDialog<Params, Result>({ component, size })` 定义参数、返回值和尺寸，`size` 默认为 `large`。尺寸不限制嵌套深度，任何尺寸都可以打开其他尺寸的子弹窗；遮挡关系始终按会话栈管理，不需要业务 z-index。

| size | 桌面最大宽度 | 窄屏 | 使用场景 |
| --- | --- | --- | --- |
| `large` | 56rem | 全屏 | 页面、交易编辑、设置 |
| `medium` | 42rem | 居中，保留四周空白 | 交易预览、图片管理及原图预览 |
| `small` | 26rem | 居中，保留四周空白 | 时间选择、确认操作 |

基础尺寸、窄屏规则和动画集中在 `components/ui/dialog.css`，`PopupHost` 将定义的尺寸传给底层 Dialog。原 `presentation` 配置已由 `size` 取代。

```tsx
import { dialogs } from "@/app/store/dialogs";
import { TransactionEditorDialog } from "@/app/pages/transaction-editor-page";

const result = await dialogs.open(TransactionEditorDialog, { row });
if (result.status === "confirmed") console.log(result.value.transactionId);
```

宿主自动注入 `DialogProps<Params, Result>` 中的 `params` 和 `dialog`。业务内容用 `PopupLayout` 组合标题、工具栏和底部操作区。不传 `title` 时不占用标题行，通过 `accessibleTitle` 提供隐藏名称；返回按钮绝对定位在左上角，`toolbar` 在同排预留按钮位置，`headerContent` 放置固定在滚动区上方的内容。快捷记账以此将模式切换和金额固定在顶部，金额控件通过 `form` 关联下方表单，继续参与必填及格式校验。保存成功后调用 `dialog.resolve(value)`，取消调用 `dialog.cancel()`。子弹窗通过 `dialog.open(definition, params)` 绑定父层；深层功能组件可用同一布局模块的 `usePopup().open()`。保存失败在当前表单显示错误并保留输入，`closeDisabled` 在提交期间阻止关闭。完成操作显式调用 `dialog.resolve(value)`；取消按钮、返回、Esc、遮罩、浏览器后退，以及关闭父层、切换账本或卸载均取消，不提交草稿。

打开动作和结果处理就近放在实际触发控件中：导航直接打开搜索、记账和设置；账户管理直接返回选中的账户；小组件编辑、复制和流水小组件配置通过独立子弹窗返回结果。各功能通过 `useLedger()` 取得保存、删除、恢复和切换账本操作，业务回调不经过页面层层转发。表单字段的 `value` / `onChange` 等受控交互仍由表单就近管理。

[工作区 Store](../src/app/store/workspace.ts) 保存内存中的当前页面、账户筛选、分析页访问状态、导航版本和反馈。导航与弹窗调用方直接执行 `selectPage`、`viewAccount`、`clearAccount`、`notify`，`App` 订阅并组合页面。重复点击当前导航仍会回到顶部，切换账本清除旧筛选和反馈。此状态不写入本机偏好或账本元数据。

只有栈顶能交互，父层保持挂载并保留表单和滚动位置。返回按钮、Esc、遮罩和浏览器后退关闭当前层，退出动画结束后完成 Promise 并恢复父层焦点。关闭父层会取消所有子层。切换账本或卸载宿主立即取消全部会话；迟到的控制器不能关闭新会话或重新打开子层。确认返回 `{ status: "confirmed", value }`，正常取消返回 `{ status: "cancelled", reason }`，不使用异常表示用户取消。

`PopupHost` 和 `PopupLayout` 合并在 `src/app/layout/popup-layout.tsx`。底层 Dialog 和动画样式在 `src/app/components/ui/`，使用浏览器 modal top layer 处理遮挡，业务组件不用维护 z-index。浏览器历史通过 `history.state` 跟踪弹窗层级，不修改地址。确认与取消的生命周期用例在 `src/app/store/dialogs.test.mjs`，焦点、滚动、动画和历史返回按下方浏览器步骤验收。

底层 Dialog 使用 `closedby="none"`，由统一栈处理 Esc、遮罩和历史返回；Esc 的 `keydown` 会阻止原生关闭请求并忽略长按重复。这样同一次关闭只结束栈顶，避免原生 CloseWatcher 的分组关闭绕过退出动画与父层保留。[HTML 关闭请求规则](https://html.spec.whatwg.org/multipage/interaction.html#close-requests-and-close-watchers)、[Dialog 的 closedby](https://html.spec.whatwg.org/multipage/interactive-elements.html#attr-dialog-closedby)。

## 账本 Store 怎么用

`LedgerProvider` 接收当前账本的 Repository。选中的账本名保存在本机偏好中，应用入口据此打开账本。`useLedgerApp()` 取得按 `book`、`meta`、`events`、`transactions`、`attachments` 和 `sync` 分组的接口。`useLedger()` 还订阅账本状态和待确认信息。编辑和删除交易都调用 `app.events.append()`，查询走 `app.transactions`。

同步网址、用户名和密码复用 `usePreference` 的 Zustand persist，和界面语言一起保存在 `localStorage` 的 `cent-double:preferences` 项中。网址沿用按账本保存的 `roots`，用户名、密码保存在对应账本的 `syncCredentials`。输入凭据即保存，不需要先测试或同步；刷新、重新打开同步设置或切换账本时恢复对应值，清空字段也立即保存。旧偏好没有凭据字段时默认使用空配置，原网址继续保留。密码不做裁剪；这些本机配置不写入账本元数据或同步日志。

```tsx
import { useBookMeta, useLedger } from "@/app/store/ledger";

function LedgerStatus() {
  const { data } = useLedger();
  const accounts = useBookMeta("accounts");
  return <p>{data.name} · {accounts.length} 个账户</p>;
}
```

`useTransactionPages(accountKey)` 首次查询最近 200 笔，虚拟列表接近末尾时续读。预览按 ID 读取，分析按所选范围查询，搜索按关键字查询。交易写入或同步后，Repository 更新查询版本。本页收到通知后重查交易，其他页面通过同账本的 `BroadcastChannel` 得到同样的通知。元数据保存则刷新分类读取，避免重查流水。切换账本或筛选时，查询只采用当前请求的结果。

`useBookMeta(type)` 订阅对应的元数据分类。分类的内容相同时保留原引用。账户、币种等共用格式从 `domain` 读取。小组件、分析视图、筛选和标签展示各自在前端 Store 定义格式，数据层只处理原始记录。

## 页面脚本怎么用

`window.app` 提供当前账本的只读查询和变更通知。查询等待数据库打开。订阅的回调收到通知后按需重查，`subscribe()` 返回取消订阅函数。切换账本后从 `window.app` 重新获取接口并订阅。

```js
const filter = { accountKey: "bank", currency: "CNY", limit: 50 };
const accounts = await window.app.meta.get("accounts");
const first = await window.app.transactions.query(filter);
if (first.nextCursor) {
  const next = await window.app.transactions.query({ ...filter, cursor: first.nextCursor });
  console.log(next.transactions);
}
```

可选条件为 `accountKey`、`currency`、`kind`、`tagKey`、`from` 和 `to`。起止日期采用 `YYYY-MM-DD`，按交易原当地日期匹配，包含两端。账户和币种同时存在时匹配同一分录。每页默认及上限均为 200 条。`nextCursor` 为 `null` 时已到末尾。切换账本或修改筛选后从第一页重新查询。

## 小组件脚本怎么写

在「设置 → 小组件」新建脚本，再从「流水管理」或分析视图编辑器添加。脚本默认版本为 `1.0`，可编辑 `@version`。读取默认可用。写入或联网各用一行 `@grant` 声明，再在小组件列表展开「权限授权」勾选。

小组件分组为空时会保存四个自带脚本。自带脚本只读，列表中的「复制」会用原源码预填新建表单，保存时使用新的 UUIDv7。手动向流水或分析视图添加脚本时可选择自定义小组件。默认分析页和已有配置可以继续引用自带脚本。

编辑器下方提供可展开的 ECharts 示例。「恢复自带小组件」补齐缺少的脚本 ID。自带脚本和自定义脚本一起通过 `meta-widget` 同步。补齐尚未出现的 ID 时，远端已有的同 ID 记录优先。

「设置 → 小组件」列表中的[「收支合计」模板](../src/app/store/widget-defaults/account-totals.js)可复制后添加到流水，统计范围默认选中「最近 7 天」（含今天）。每个币种显示一根横条，左端是红色支出金额，右端是绿色收入金额，币种居中。色段长度按该币种的正数收支比例分配，零或负数按原值显示。

自带图表脚本提供简约和详细两套内容。脚本可以自定义切换图标，收支趋势使用通用的简约和详细图标。已安装的受支持旧版原样脚本会更新到新版并进入待同步队列。如果同步时发现远端已有修改或删除，就采用远端记录。

在小组件列表点击垃圾桶可以删除脚本。删除通过原 ID 下的 `null` 记录同步。流水和分析会跳过已删除的脚本，恢复自带脚本后原位置可继续使用。

```js
// ==UserScript==
// @version 1.0
// ==/UserScript==

const count = ctx.transactions.length;
if (ctx.view === "detail") {
  ctx.table({ caption: ctx.widgetTitle, label: "范围", columns: ["笔数"], rows: [{ label: "本期", values: [String(count)] }] });
} else {
  ctx.chart({
    title: { text: ctx.widgetTitle, left: "center" },
    xAxis: { type: "category", data: ["本期"] },
    yAxis: { type: "value" },
    series: [{ type: "bar", data: [count] }],
  });
}
```

| 接口 | 用法 |
| --- | --- |
| `ctx.transactions` | 读取筛选后的交易及匹配分录。交易保留 `tags` ID，另提供同顺序的 `tagNames`。分录保留 `accountKey`，另提供 `accountName` |
| `ctx.accounts`、`ctx.tags` | 读取账户和标签，按 `key` 查询对应的 `name` |
| `ctx.version`、`ctx.locale`、`ctx.widgetTitle`、`ctx.escape(value)` | 获取脚本版本、界面语言、小组件保存的名称和转义 HTML 文本 |
| `ctx.render(html, css?)` | 渲染静态 HTML、SVG 和 CSS，例如表格、统计卡片、内联图形 |
| `ctx.view` | 左上角按钮选择的视图，值为 `"simple"` 或 `"detail"`。切换后重新运行脚本 |
| `ctx.views({ simple, detail })`、`ctx.views(null)` | 自定义视图按钮时，每项填写 `{ icon, label }`。按钮显示目标视图的图标和辅助名称。图标可选 `layout-grid`、`table-2`、`calendar-days`、`chart-line`、`chart-pie`、`chart-column`。单视图脚本可传 `null` 隐藏切换按钮 |
| `ctx.title(text)` | 显式显示卡片标题，默认隐藏，传 `null` 可清除。图表内标题通过 `ctx.chart` 的 `title` 配置 |
| `ctx.chart(option, { label, height }?)` | 传入 ECharts 配置，应用验证后渲染。可选的 `label` 是辅助阅读名称，`height` 是像素 |
| `ctx.table({ label, columns, rows })` | 提交表头和数据。每行是 `{ label, values: string[] }` |
| `ctx.select({ key, label, options, initial?, display? })` | 生成选择控件并返回当前值。`options` 为 `{ value, label }[]`。`display` 可取 `"buttons"` 或 `"select"`，默认下拉选择 |
| `await ctx.report(query)` | 从当前筛选范围汇总，可查询 `trend`、`categories` 和 `accountTotals`。金额以 `{ units: bigint, scale: number }` 返回，脚本自行决定图表坐标和显示格式 |
| `ctx.fetch(url, options?)` | 声明并勾选 `@grant network`。每个允许的 HTTP 或 HTTPS 来源用一行 `@connect https://example.com` 声明。支持 GET 和 POST，响应提供 `ok`、`status`、`text()`、`json()` |
| `ctx.writeTransaction(change)` | 声明并勾选 `@grant write:transactions`。用户点击「运行写入」后 `ctx.mode` 为 `"write"`，可提交一条标准 `TransactionAction`。普通渲染的模式是 `"render"` |

### ECharts 图表

将配置直接传给 `ctx.chart()`。使用脚本提供的数值时，可以声明 `@grant none`。

```js
// ==UserScript==
// @version 1.0
// @grant none
// ==/UserScript==

ctx.chart({
  title: { text: "月度对比" },
  tooltip: { trigger: "axis" },
  legend: { show: true },
  xAxis: { type: "category", data: ["一月", "二月", "三月"] },
  yAxis: { type: "value" },
  series: [
    { name: "支出", type: "bar", data: [12, 18, 9] },
    { name: "收入", type: "line", data: [20, 25, 22], smooth: true },
  ],
});
```

饼图使用 `series: [{ type: "pie", radius: ["35%", "65%"], data: [{ name: "餐饮", value: 40 }] }]`。脚本接口接受 `line`、`bar`、`pie` 和日历坐标系下的 `heatmap`，以及常用的标题、坐标轴、图例、提示和配色选项。折线和柱状图需要给出两个坐标轴，可用 `null` 表示缺失点。宿主校验配置并自动调整图表尺寸。[ECharts 配置文档](https://echarts.apache.org/zh/option.html)

自带收支趋势在简约视图显示日历，在详细视图显示折线图。左上角的图标直接切换两套内容。日历按月查看每天的数值，详细视图覆盖当前筛选期间，两个视图共用账本筛选和币种。详细视图用 `ctx.report({ type: "trend", metric: "cashflow", interval: "auto" })` 汇总，日历指定 `interval: "day"`。类别汇总可指定 `{ type: "categories", metric: "expense", positiveOnly: true }`，收支合计使用 `{ type: "accountTotals" }`。

脚本在隔离 iframe 中的 Worker 运行，超时会终止。联网由宿主转发到授权的来源，浏览器不附带 Cookie，禁止重定向和访问本应用来源，并遵循目标服务器的 CORS 规则。

写入通过账本操作日志保存。用 `ctx.newTransactionId` 新建交易，已有交易限于当前筛选范围。编辑时 `set.payload` 应填完整交易及分录，账户和标签使用原始 ID，借贷校验与冲突检查沿用普通记账。

写入和联网按本机、账本、小组件和源码分别保存授权。修改源码，包括版本号或网络来源后，需要对新版本重新勾选。此前从卡片授予的整份脚本权限也需要重新勾选。只读脚本直接运行，已有的读取声明可以省略。

## Repository 内部接口

一个实例对应一个账本。入口是 `createRepository(name)`，调用 `open()` 后可用 `save(change, expected?)` 写操作事件，用 `testConnection(config)` 测试连接，或用 `sync(config)` 同步。编辑或删除时将读取到的原交易作为 `expected` 传入，以检测同时修改。使用完调用 `close()`。

`queryTransactions(query)` 从 IndexedDB 索引读取一页匹配的交易。下方示例可用于数据层用例。

```ts
import { createRepository } from "@/data";
import type { TransactionAction } from "@/domain/transaction-action";
import type { DavConfig } from "@/domain/webdav-config";

async function saveAndSync(change: TransactionAction, config: DavConfig) {
  const repository = createRepository("生活");
  const unsubscribe = repository.subscribe(() => {
    console.log(repository.getSnapshot().view.pendingCount);
  });
  try {
    await repository.open();
    await repository.save(change);
    await repository.sync(config);
  } finally {
    unsubscribe();
    repository.close();
  }
}
```

Repository 用 `EventTarget` 发布 `change` 通知。账本 Store 使用 `useSyncExternalStore` 订阅快照。Repository 收到跨标签页的同账本变化后重读 IndexedDB。[React 外部 store 文档](https://react.dev/reference/react/useSyncExternalStore)

Repository 的 `getMeta(type)` 返回以记录 key 为键的原始 JSON 对象。分类对应远端文件名的后缀，例如 `accounts` 对应 `meta-accounts`。分类 store 将保存校验传给 `repository.updateMeta(type, key, edit)`。回调读取同组的最新原始记录并返回新值，在同一个 IndexedDB 写事务内完成校验和写入。

请求日志通过 `repository.events` 的 `sync-log` 提供，`CustomEvent<RepositoryLog>.detail` 包含步骤、详情和级别。[账本 Store](../src/app/store/ledger.tsx)将这些日志转发到内存中的 Zustand store。写入及同步结果由各自的 Promise 返回。

### Repository 内部两条路径

- `save` 提交 `set` 或 `remove`。IndexedDB 在同一事务里校验、保存事件和重建投影。
- `sync` 用 WebDAV 适配器调用 `syncBook(store, remote, log)`。每轮先列出并下载 `meta-*`，按记录 key 应用，文件版本与本机元数据一起提交。事件分块和元数据各自保存版本。同步核心通过 [本机账本接口](../src/data/storage/store.ts) 提交状态，通过 [远端接口](../src/data/sync/remote.ts) 列出、下载和写入文件。内存测试使用同一同步入口。

改规则时先找规则归属，再改对应的用例。修改借贷规则只需打开账务文件和账务测试。修改请求头只需打开 WebDAV 适配器。跨文件的存储格式以[数据契约](transaction-data-model.md)为准，完整产品行为和验收编号在[需求文档](requirements.md)。

## 跑用例

| 命令 | 检查什么 |
| --- | --- |
| `pnpm test` | Repository、借贷校验、事件投影、分块同步、日期筛选、收支汇总和图表计算 |
| `pnpm check` | TypeScript 类型 |
| `pnpm build` | 生产构建和 PWA 的离线资源 |

### 本机浏览器验收

1. 用 `pnpm dev` 打开应用，在测试账本新建一笔平衡交易。随后编辑、删除并刷新，观察交易投影和待确认事件数量。
2. 打开「同步」，输入允许当前页面来源的测试 WebDAV 地址，先测试连接再同步。日志应显示下载、预分配、上传和回读。回读确认后，流水展示正式下标。回到流水页点击快捷同步，确认图标在同步时旋转，结束后显示结果。用另一个浏览器会话打开同名账本，确认能下载该交易。
3. 刷新页面后，日志清空，地址和本机事件保留。切换到另一个账本，连接字段和交易读取所选账本的数据。
4. 用 `pnpm build` 和 `pnpm preview` 加载应用，等离线资源就绪后断网刷新，验证仍可打开账本和保存交易。
5. 分别在窄屏和宽屏切换「流水」「同步」「设置」。窄屏滚动内容时可透过底栏看到背景。调整窗口宽度后，检查同一导航移到侧边，已填写的连接地址和当前页保留。
6. 在「记一笔」分别试用支出和收入，检查金额和账户生成的两条分录。切到高级，确认已填值带入分录，再试用单独的分录金额键盘。
7. 打开版本 1 或 2 的测试账本，在开发者工具确认数据库已升到版本 3。通过账户管理查看流水，编辑一笔交易并替换分录账户，检查旧账户结果移除、新账户结果出现。同一账户的多条分录应只匹配同一交易一次。
8. 用至少 201 笔交易的账本检查流水。首次打开读取最近 200 笔，接近已加载列表末尾时读下一页。用控制台查询验证两页没有重复交易，较早的交易仍可通过日期和搜索找到。
9. 新建一个只读小组件和一个同时申请写入、联网的小组件。添加到分析后，只读小组件应直接运行。后者勾齐才运行，刷新后保留勾选，取消任意一项或修改脚本版本后应再次显示授权提示。同步后检查 `meta-widget` 只包含脚本定义。
10. 打开「设置 → 账户管理 → 编辑账户」，使用浏览器后退或 Esc 逐层返回。父层未提交输入、列表滚动和触发按钮的焦点应保留；从账户管理查看流水时，两层 Promise 完成后返回带账户筛选的流水页。
11. 从交易预览打开编辑，保存后回到同一预览并显示新内容；提交不平衡分录时编辑器保留输入并显示错误。删除确认取消后仍显示原预览。切换账本关闭全部弹窗，未完成会话不能影响新账本。
12. 在费用账户下创建子账户，从快捷支出点击父账户展开第二阶段，再点击子账户。应只有子账户显示选中，金额输入框获得焦点；保存后借方使用子账户 key。收入入口同样处理。通过「编辑」管理账户后返回，已填金额保留。
13. 打开快捷记账，顶部将返回按钮、「支出／收入／高级」与金额、币种紧凑并排展示；滚动账户区域时金额仍可见。切换模式、打开账户管理再返回，金额与选中账户保留；金额为空或格式错误时不能保存。窄屏和横屏下返回按钮不遮挡模式按钮或输入框；带标题的设置和交易预览仍显示标题。
14. 在快捷记账选择历史日期、添加多张图片，切换模式后日期、偏移和图片仍保留。保存后重新打开预览及编辑器，原图可见且时间不变；刷新页面后仍可读取。取消编辑不留下新增图片，移除图片并保存只解除关联。选择空图片或非图片应显示错误并保留已有输入；保存失败时保留图片草稿供重试。缺少本机副本的附件保留引用并显示占位。
15. 简易支出／收入的时间摘要、图片图标、备注依次保持一行并位于键盘正上方，备注占据最右侧剩余宽度。默认时间摘要只显示时分，改为其他日期后显示完整日期。点击时间打开全局小弹窗，修改后点击完成，父编辑器才更新为新时间，重新打开仍为确认后的值。取消、返回、Esc、遮罩或浏览器后退后，父编辑器保留原时间和其他输入。时间为空时完成按钮触发必填校验，取消仍能退出且保留原时间。图片图标打开全局中号弹窗，选入图片后完成才更新数量角标；重新打开可继续添加或移除，取消、返回、Esc、遮罩和浏览器后退不回写图片变更。点缩略图打开第三层原图预览，返回只关闭预览，管理层及编辑器内容保留。高级编辑复用同一图片弹窗，窄屏中号弹窗四周保留空白且内容可滚动。备注切换到高级模式后显示为摘要，保存后在交易预览中可见。

16. 从交易预览（medium）打开编辑器（large），再打开时间选择（small）。三层均保持挂载，仅栈顶可操作；关闭时间只返回编辑器，关闭编辑器返回预览。手机上 large 全屏，medium/small 均居中；关闭确认（small）只取消当前确认。
17. 在独立测试源的同步设置中填写测试网址、用户名和密码，不点击测试或同步。关闭再打开、刷新页面后应恢复三项；换账本显示对应配置，切回后恢复原配置。清空用户名、密码或网址后刷新，字段应保持为空。测试截图使用虚构凭据，密码保持掩码，不输出真实 localStorage 内容。

18. 在快捷金额输入 `0.1+0.2`，应预览并计算为 `0.3`；键盘右列可输入加减乘除，`12+3×4` 得到 `24`。直接保存算式后交易只显示计算金额。高级分录金额同样支持算式；除零、不完整算式或负结果不能保存且保留输入。JPY 按整数四舍五入，CNY 保留至两位小数；鼠标选区替换和退格后光标正确，窄屏键盘无横向溢出。
