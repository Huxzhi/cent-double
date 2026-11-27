# Cent Double

复式记账 PWA，使用 pnpm、React、TypeScript、Tailwind CSS 和 IndexedDB，离线可用，以 GitHub 或 WebDAV 远端内容为准。

前端状态使用 Zustand，图标使用 Lucide Icons。多语言入口是 `@/app/locale` 的 `useIntl`，本机偏好入口是 `@/app/store/preference` 的 `usePreference`。

开发从[代码导航与用例](docs/development.md)开始。账本 Repository 的公共入口是 `@/data`，React 通过 `useSyncExternalStore` 读取账本快照。

一个账本对应一个 IndexedDB 数据库及同名远端目录。本机编辑追加操作事件并生成交易投影。同步先应用远端变化，再向 `events-<start>` 上传待确认事件。

## WebDAV 同步测试

```sh
pnpm install
pnpm dev
```

打开终端显示的本机地址，输入可写的 WebDAV 父目录和凭据。点「测试连接」可只读检查父目录。点「立即同步」后，应用会在父目录下使用与当前账本同名的子目录，首次写入时可创建子目录及 `meta-currency`，并向 `events-<start>` 追加交易事件。使用已有账本子目录时，输入其父目录并切换到对应账本名。

- 可以离线创建、编辑、删除逐币种平衡的交易。同步会按关键字读取远端元数据，先应用远端事件，再压缩并条件上传本机待确认事件。
- WebDAV 地址按账本保存在 `localStorage`。表单凭据和同步日志只在当前页面会话内保留。展开日志行可查看请求、响应体、版本、下标及提交内容。
- 开发、预览和部署都由浏览器直连 WebDAV。跨域服务需要通过 CORS 允许页面来源、使用的方法及请求头，并暴露 `ETag` 响应头。服务端提供可用的强 ETag 时，应用用 `If-Match` 追加。只有弱 ETag、缺少 ETag 或 GET 与目录的 ETag 不一致时，应用使用内容哈希在写入前重读核对，仅适用于单写入者。两种路径都回读并确认事件。[HTTP 条件请求](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1)
- 多设备写入依赖服务端执行 `PUT` 的 `If-Match` 和 `If-None-Match`。OpenList 的上传和回读已通过单客户端测试，其公开源码的 `PUT` 处理将这两种条件头列为待支持。[OpenList WebDAV 源码](https://github.com/OpenListTeam/OpenList/blob/main/server/webdav/webdav.go)

## PWA 安装与离线

生产站点通过 HTTPS 提供。打开站点后可使用浏览器的「安装应用」或「添加到主屏幕」，从安装图标启动时以独立窗口运行。

`pnpm build` 将 [Service Worker 源码](src/sw.ts) 编译为 `dist/sw.js`，并注入预缓存资源清单。首次在线访问时，Service Worker 预缓存应用资源。用 `pnpm preview` 验证安装及断网重启。新版 Service Worker 会在旧窗口全部退出后接管。`pnpm dev` 也注册开发用 Service Worker，完整离线缓存由生产构建提供。

- [需求文档](docs/requirements.md)
- [数据契约](docs/transaction-data-model.md)与[领域类型和校验](src/domain/)
- [术语](GLOSSARY.md)与[ADR 设计稿](docs/adr/0001-persist-transaction-events.md)
