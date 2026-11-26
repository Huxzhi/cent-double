import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../test/load-source.mjs";
import { event, id, setTransaction } from "../../test/ledger-fixtures.mjs";

const [{ createRepository }, { projectEvents }, { readBookSettings, saveMainCurrency }] = await loadSource(
  "/src/data/index.ts", "/src/data/ledger/projection.ts", "/src/app/store/book-settings.ts",
);

function memoryBook(name, backing = [], metadata = []) {
  let closed = false;
  return {
    name,
    get closed() { return closed; },
    close() { closed = true; },
    async readView() {
      const events = structuredClone(backing);
      return {
        view: {
          pending: new Set(events.map(({ changes }) => changes[0].payload.transactionId)),
          pendingCount: events.length,
        },
        meta: structuredClone(metadata),
      };
    },
    async queryTransactions() {
      return { transactions: projectEvents(backing), nextCursor: null };
    },
    async save(change) {
      const saved = event(100 + backing.length, change);
      backing.push(saved);
      return saved;
    },
    async updateMeta(type, key, edit) {
      const rows = metadata.filter((row) => row.type === type);
      const records = Object.fromEntries(rows.map(({ key, value }) => [key, value]));
      const existing = metadata.findIndex((row) => row.type === type && row.key === key);
      metadata[existing < 0 ? metadata.length : existing] = { type, key, value: edit(records), pending: true };
    },
  };
}

test("主货币按账本保存在元数据中，重开后保留，并校验自定义币种", async (context) => {
  const metadata = [];
  const home = createRepository("main-currency-home", async () => memoryBook("main-currency-home", [], metadata));
  const travel = createRepository("main-currency-travel", async () => memoryBook("main-currency-travel"));
  context.after(() => { home.close(); travel.close(); });
  await home.open();
  await travel.open();
  assert.equal(readBookSettings(home.getMeta("book")).mainCurrency, "CNY");
  await saveMainCurrency(home, "USD");
  assert.equal(readBookSettings(home.getMeta("book")).mainCurrency, "USD");
  assert.equal(readBookSettings(travel.getMeta("book")).mainCurrency, "CNY");
  assert.throws(() => saveMainCurrency(home, "missing"));
  assert.equal(readBookSettings(home.getMeta("book")).mainCurrency, "USD");
  await home.updateMeta("currency", "points:coffee", () => ({ name: "Coffee points", decimals: 0 }));
  await saveMainCurrency(home, "points:coffee");
  home.close();
  await home.open();
  assert.equal(readBookSettings(home.getMeta("book")).mainCurrency, "points:coffee");
  assert.deepEqual(metadata.find(({ type }) => type === "book"), {
    type: "book", key: "mainCurrency", value: "points:coffee", pending: true,
  });
});

test("Repository 用 EventTarget 发布稳定快照，并支持取消订阅", async (context) => {
  const book = memoryBook("repo-snapshot");
  const repository = createRepository(book.name, async () => book);
  context.after(() => repository.close());
  assert(repository.events instanceof EventTarget);

  const initial = repository.getSnapshot();
  assert.equal(initial.status, "closed");
  assert.strictEqual(repository.getSnapshot(), initial);
  const notifications = [];
  const unsubscribe = repository.subscribe(() => notifications.push(repository.getSnapshot()));

  await repository.open();
  const ready = repository.getSnapshot();
  assert.equal(ready.status, "ready");
  assert.strictEqual(repository.getSnapshot(), ready);
  assert.strictEqual(notifications.at(-1), ready);

  const saving = repository.save(setTransaction(1));
  assert.equal(repository.getSnapshot().operation, "save");
  await saving;
  const saved = repository.getSnapshot();
  assert.equal(saved.operation, null);
  assert.equal((await repository.queryTransactions()).transactions[0].id, id(1));
  assert.equal(saved.view.pendingCount, 1);
  assert.equal(ready.view.pendingCount, 0);
  assert.strictEqual(repository.getSnapshot(), saved);
  assert.strictEqual(notifications.at(-1), saved);

  const notificationCount = notifications.length;
  unsubscribe();
  repository.close();
  assert.equal(repository.getSnapshot().status, "closed");
  assert.equal(notifications.length, notificationCount);
  assert(book.closed);
});

test("Repository 校验并转发分页查询，快照只包含账本状态", async (context) => {
  const backing = [event(10, setTransaction(1)), event(11, setTransaction(2))];
  const book = memoryBook("repo-account-lookup", backing);
  const calls = [];
  const nextCursor = { orderTime: 0, id: id(1) };
  book.queryTransactions = async (query) => {
    calls.push(query);
    return { transactions: projectEvents(backing).slice(0, 1), nextCursor };
  };
  const repository = createRepository(book.name, async () => book);
  context.after(() => repository.close());

  await assert.rejects(repository.queryTransactions({ accountKey: "bank" }), /ledger is not open/);
  await repository.open();
  const snapshot = repository.getSnapshot();
  const query = { accountKey: "bank", currency: "CNY", limit: 1, cursor: nextCursor };
  const page = await repository.queryTransactions(query);
  assert.deepEqual(page.transactions.map(({ id }) => id), [id(1)]);
  assert.equal(page.nextCursor, nextCursor);
  await assert.rejects(repository.queryTransactions({ limit: 201 }));
  await assert.rejects(repository.queryTransactions({ book: "other" }));
  await assert.rejects(repository.queryTransactions({ from: "2026-02-02", to: "2026-02-01" }));
  assert.deepEqual(calls, [query]);
  assert.deepEqual(Object.keys(snapshot.view).sort(), ["pending", "pendingCount"]);
  assert.strictEqual(repository.getSnapshot(), snapshot);
});

test("Repository 返回分类的原始记录，仅更新变化分类的引用", async (context) => {
  const book = memoryBook("repo-meta", [], [
    { type: "accounts", key: "bank", value: { type: "asset", name: "现金", provider: { id: 2 } } },
    { type: "tags", key: "dining", value: { name: "餐饮", typeKey: "purpose" } },
    { type: "widget", key: "future", value: ["new format", 12] },
    { type: "custom-settings", key: "theme", value: { color: "blue" } },
    { type: "system", key: "webdavDirectory", value: "internal" },
  ]);
  const repository = createRepository(book.name, async () => book);
  context.after(() => repository.close());
  const emptyAccounts = repository.getMeta("accounts");
  assert.deepEqual(emptyAccounts, {});
  assert.deepEqual(repository.getMeta("currency"), {});
  await repository.open();
  const accounts = repository.getMeta("accounts");
  const tags = repository.getMeta("tags");
  assert.deepEqual(tags, { dining: { name: "餐饮", typeKey: "purpose" } });
  assert.deepEqual(repository.getMeta("widget"), { future: ["new format", 12] });
  assert.deepEqual(repository.getMeta("custom-settings"), { theme: { color: "blue" } });
  assert.deepEqual(repository.getMeta("system"), {});
  const seen = [];
  const unsubscribe = repository.subscribe(() => seen.push(repository.getMeta("accounts")));
  await repository.save(setTransaction(1));
  assert.strictEqual(repository.getMeta("accounts"), accounts);
  await repository.updateMeta("accounts", "bank", ({ bank }) => ({ ...bank, name: "备用金" }));
  assert.deepEqual(repository.getMeta("accounts"), { bank: { type: "asset", name: "备用金", provider: { id: 2 } } });
  assert.strictEqual(seen.at(-1), repository.getMeta("accounts"));
  assert.strictEqual(repository.getMeta("tags"), tags);
  unsubscribe();
  repository.close();
  assert.strictEqual(repository.getMeta("accounts"), emptyAccounts);
});

test("关闭后忽略旧的打开结果，随后可以安全重新打开", async (context) => {
  const stale = memoryBook("repo-reopen");
  const active = memoryBook(stale.name, [event(10, setTransaction(2))]);
  let finishOpening;
  const slowOpen = new Promise((resolve) => { finishOpening = resolve; });
  let attempt = 0;
  const repository = createRepository(stale.name, () => ++attempt === 1 ? slowOpen : Promise.resolve(active));
  context.after(() => repository.close());

  const first = repository.open();
  assert.strictEqual(repository.open(), first);
  await Promise.resolve();
  repository.close();
  await repository.open();
  finishOpening(stale);
  await first;

  assert.equal(repository.getSnapshot().status, "ready");
  assert.equal((await repository.queryTransactions()).transactions[0].id, id(2));
  assert(stale.closed);
  assert(!active.closed);
});

test("关闭账本时，已发起的保存可以提交，但旧操作不会再发布快照", async () => {
  const book = memoryBook("repo-close-save");
  const save = book.save;
  let finish;
  const released = new Promise((resolve) => { finish = resolve; });
  book.save = async (change) => {
    await released;
    return save(change);
  };
  const repository = createRepository(book.name, async () => book);
  await repository.open();
  const writing = repository.save(setTransaction(1));
  await assert.rejects(repository.save(setTransaction(2)), /current ledger operation/);
  repository.close();
  const closed = repository.getSnapshot();
  assert.equal(closed.status, "closed");
  assert(!book.closed);
  finish();
  await writing;
  assert(book.closed);
  assert.strictEqual(repository.getSnapshot(), closed);
});

test("同账本的另一个 Repository 收到保存通知并重读投影", { timeout: 2000 }, async (context) => {
  const backing = [];
  const open = async (name) => memoryBook(name, backing);
  const source = createRepository("repo-broadcast", open);
  const peer = createRepository("repo-broadcast", open);
  context.after(() => { source.close(); peer.close(); });
  await Promise.all([source.open(), peer.open()]);
  const updated = new Promise((resolve) => {
    const unsubscribe = peer.subscribe(() => {
      if (peer.getSnapshot().view.pendingCount === 1) {
        unsubscribe();
        resolve();
      }
    });
  });
  await source.save(setTransaction(1));
  await updated;
  assert.equal((await peer.queryTransactions()).transactions[0].id, id(1));
});

test("WebDAV 测试失败通过独立日志事件通知，账本仍可继续使用", async (context) => {
  const book = memoryBook("repo-log");
  const repository = createRepository(book.name, async () => book);
  context.after(() => repository.close());
  await repository.open();
  const logs = [];
  repository.events.addEventListener("sync-log", (notification) => logs.push(notification.detail));

  await assert.rejects(repository.testConnection({ root: "invalid URL", username: "", password: "", relay: false }));
  assert.equal(logs.length, 1);
  assert.equal(logs[0].step, "Connection test failed");
  assert.equal(logs[0].level, "error");
  assert.equal(repository.getSnapshot().status, "ready");
  assert.equal(repository.getSnapshot().operation, null);
  await repository.save(setTransaction(1));
  assert.equal(repository.getSnapshot().view.pendingCount, 1);
});
