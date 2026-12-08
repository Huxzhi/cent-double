# Cent Double

Cent Double 是一款可以离线使用的个人复式记账应用。在手机或电脑上记一笔午餐支出，只需选择付款账户、支出科目并输入金额，应用会生成对应的借贷分录。账本保存在当前浏览器的 IndexedDB 中，需要跨设备使用时，可以连接自己的 WebDAV 服务。

[打开 Cent Double 在线版](https://cent-double.pages.dev/)

> 在线版托管在 Cloudflare Pages。中国大陆部分网络访问 `pages.dev` 可能较慢或无法打开，可能需要使用代理或 VPN（翻墙）。也可以按下文步骤自行部署。

## 记账与分析

- **记一笔**：快捷录入支出、收入和转账，也可以在高级模式下逐条填写借贷分录。每种币种分别核对借贷平衡。
- **查看流水**：按日期浏览交易，点开一笔可查看分录或修改记录，也可以用关键词查找历史交易。
- **分析账本**：按周、月、年或自选时段查看收支趋势和支出构成，按账户、币种或标签筛选交易。

## 界面截图

两张截图使用同一份虚构账本。手机端的流水按日列出交易，桌面端的分析页汇总当月收支。

<img src="docs/screenshots/ledger.png" alt="手机端流水，展示午餐、地铁等交易的付款账户、金额和同步状态" width="330">

![桌面端分析，展示示例账本的收支趋势、支出构成与交易笔数](docs/screenshots/analysis.png)

## 部署到 Cloudflare Pages

1. 将本仓库 Fork 或推送到自己的 GitHub 或 GitLab 账户。
2. 在 Cloudflare 控制台打开 **Workers & Pages**，选择 **Create application**，进入 **Pages** 后选择导入已有 Git 仓库。
3. 选中仓库，按下表填写构建设置，点击 **Save and Deploy**。
4. 构建完成后，打开 Cloudflare 分配的 `https://<项目名>.pages.dev`。以后推送到生产分支时，Pages 会自动重新构建并发布。[Cloudflare Pages Git 部署指南](https://developers.cloudflare.com/pages/get-started/git-integration/)

| 设置项 | 值 |
| --- | --- |
| 生产分支 | `main` |
| 根目录 | 留空，使用仓库根目录 |
| 构建命令 | `pnpm build` |
| 构建输出目录 | `dist` |
| 构建环境变量 | `NODE_VERSION=24`、`PNPM_VERSION=10.28.2` |

Pages 只需托管构建生成的静态文件。WebDAV 地址和凭据在应用内按账本设置。

## 本地运行

使用 Node.js 24 和项目指定的 pnpm 10.28.2，在仓库根目录运行：

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本机地址即可记账。要预览生产版本，依次运行 `pnpm build` 和 `pnpm preview`。

## WebDAV 同步（可选）

在应用的同步设置中输入可写的 WebDAV 父目录和凭据。点「测试连接」可只读检查父目录。点「立即同步」后，应用会在父目录下使用与当前账本同名的子目录，首次写入时可创建子目录及 `meta-currency`，并向 `events-<start>` 追加交易事件。使用已有账本子目录时，输入其父目录并切换到对应账本名。

- 可以离线创建、编辑、删除逐币种平衡的交易。同步会按关键字读取远端元数据，先应用远端事件，再压缩并条件上传本机待确认事件。
- WebDAV 地址和凭据按账本保存在当前浏览器的 `localStorage`。同步日志只在内存中保留。展开日志行可查看请求、响应体、版本、下标及提交内容。
- 开发、预览和部署都由浏览器直连 WebDAV。跨域服务需要通过 CORS 允许页面来源、使用的方法及请求头，并暴露 `ETag` 响应头。服务端提供可用的强 ETag 时，应用用 `If-Match` 追加。只有弱 ETag、缺少 ETag 或 GET 与目录的 ETag 不一致时，应用使用内容哈希在写入前重读核对，仅适用于单写入者。两种路径都回读并确认事件。[HTTP 条件请求](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1)
- 多设备写入依赖服务端执行 `PUT` 的 `If-Match` 和 `If-None-Match`。OpenList 的上传和回读已通过单客户端测试，其公开源码的 `PUT` 处理将这两种条件头列为待支持。[OpenList WebDAV 源码](https://github.com/OpenListTeam/OpenList/blob/main/server/webdav/webdav.go)

## PWA 安装与离线

生产站点通过 HTTPS 提供。打开站点后可使用浏览器的「安装应用」或「添加到主屏幕」，从安装图标启动时以独立窗口运行。

`pnpm build` 将 [Service Worker 源码](src/sw.ts) 编译为 `dist/sw.js`，并注入预缓存资源清单。首次在线访问时，Service Worker 预缓存应用资源。用 `pnpm preview` 验证安装及断网重启。新版 Service Worker 会在旧窗口全部退出后接管。`pnpm dev` 也注册开发用 Service Worker，完整离线缓存由生产构建提供。

## 开发文档

前端使用 React、TypeScript 和 Tailwind CSS，状态管理使用 Zustand，图标使用 Lucide Icons。多语言入口是 `@/app/locale` 的 `useIntl`，本机偏好入口是 `@/app/store/preference` 的 `usePreference`。账本 App 的公共入口是 `@/data`，React 通过 `useSyncExternalStore` 读取账本快照。

- [代码导航与用例](docs/development.md)
- [需求文档](docs/requirements.md)
- [数据契约](docs/transaction-data-model.md)与[领域类型和校验](src/domain/)
- [术语](GLOSSARY.md)与[ADR 设计稿](docs/adr/0001-persist-transaction-events.md)
