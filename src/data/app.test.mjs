import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../test/load-source.mjs";
import { event, id, setTransaction } from "../../test/ledger-fixtures.mjs";

const [{ App }, { projectEvents }, { readBookSettings, saveMainCurrency }] = await loadSource(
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
  const home = new App("main-currency-home", async () => memoryBook("main-currency-home", [], metadata));
  const travel = new App("main-currency-travel", async () => memoryBook("main-currency-travel"));
  context.after(() => { home.book.close(); travel.book.close(); });
  await home.book.open();
  await travel.book.open();
  assert.equal(readBookSettings(home.meta.get("book")).mainCurrency, "CNY");
  await saveMainCurrency(home.meta, "USD");
  assert.equal(readBookSettings(home.meta.get("book")).mainCurrency, "USD");
  assert.equal(readBookSettings(travel.meta.get("book")).mainCurrency, "CNY");
  assert.throws(() => saveMainCurrency(home.meta, "missing"));
  assert.equal(readBookSettings(home.meta.get("book")).mainCurrency, "USD");
  await home.meta.save("currency", "points:coffee", () => ({ name: "Coffee points", decimals: 0 }));
  await saveMainCurrency(home.meta, "points:coffee");
  home.book.close();
  await home.book.open();
  assert.equal(readBookSettings(home.meta.get("book")).mainCurrency, "points:coffee");
  assert.deepEqual(metadata.find(({ type }) => type === "book"), {
    type: "book", key: "mainCurrency", value: "points:coffee", pending: true,
  });
});

test("App 发布稳定的账本快照，并支持取消订阅", async (context) => {
  const book = memoryBook("repo-snapshot");
  const app = new App(book.name, async () => book);
  context.after(() => app.book.close());

  const initial = app.book.get();
  assert.equal(initial.status, "closed");
  assert.strictEqual(app.book.get(), initial);
  const notifications = [];
  const unsubscribe = app.on("change", (snapshot) => notifications.push(snapshot));

  await app.book.open();
  const ready = app.book.get();
  assert.equal(ready.status, "ready");
  assert.strictEqual(app.book.get(), ready);
  assert.strictEqual(notifications.at(-1), ready);

  const saving = app.events.append(setTransaction(1));
  assert.equal(app.book.get().operation, "save");
  await saving;
  const saved = app.book.get();
  assert.equal(saved.operation, null);
  assert.equal((await app.transactions.query()).transactions[0].id, id(1));
  assert.equal(saved.view.pendingCount, 1);
  assert.equal(ready.view.pendingCount, 0);
  assert.strictEqual(app.book.get(), saved);
  assert.strictEqual(notifications.at(-1), saved);

  const notificationCount = notifications.length;
  unsubscribe();
  app.book.close();
  assert.equal(app.book.get().status, "closed");
  assert.equal(notifications.length, notificationCount);
  assert(book.closed);
});

test("写入事件提交后通知，校验失败保留原投影并允许再次保存", async (context) => {
  const app = new App(`app-persistence-${crypto.randomUUID()}`);
  context.after(() => app.book.close());
  await app.book.open();

  const versions = [];
  const unsubscribe = app.on("change", ({ transactionVersion, view }) => {
    versions.push([transactionVersion, view.pendingCount]);
  });
  context.after(unsubscribe);

  const invalid = setTransaction(1);
  invalid.payload.postings[1].amount = "1.00";
  await assert.rejects(app.events.append(invalid), /balance/);
  assert.equal(app.book.get().operation, null);
  assert(versions.every(([version, pending]) => version === 0 && pending === 0));
  assert.equal(await app.transactions.get(id(1)), undefined);

  const defaults = { dining: { name: "餐饮" } };
  assert.equal(await app.meta.insertMissing("tags", defaults), 1);
  assert.equal(await app.meta.insertMissing("tags", defaults), 0);
  await app.events.append(setTransaction(1));
  assert.deepEqual(versions.at(-1), [1, 1]);
  const original = await app.transactions.get(id(1));
  await app.events.append(setTransaction(1, { description: "已修改" }), { expected: original });
  const remove = { action: "remove", payload: { transactionId: id(1) } };
  await assert.rejects(app.events.append(remove, { expected: original }), /changed elsewhere/);
  assert.deepEqual(versions.at(-1), [2, 2]);
  assert.equal((await app.transactions.get(id(1))).description, "已修改");

  await app.events.append(remove, { expected: await app.transactions.get(id(1)) });
  assert.deepEqual(versions.at(-1), [3, 3]);
  unsubscribe();
  app.book.close();
  await app.book.open();
  assert.equal(app.book.get().view.pendingCount, 3);
  assert.equal(await app.transactions.get(id(1)), undefined);
  assert.deepEqual(app.meta.get("tags"), defaults);
});

test("App 校验并转发分页查询，快照只包含账本状态", async (context) => {
  const backing = [event(10, setTransaction(1)), event(11, setTransaction(2))];
  const book = memoryBook("repo-account-lookup", backing);
  const calls = [];
  const nextCursor = { orderTime: 0, id: id(1) };
  book.queryTransactions = async (query) => {
    calls.push(query);
    return { transactions: projectEvents(backing).slice(0, 1), nextCursor };
  };
  const app = new App(book.name, async () => book);
  context.after(() => app.book.close());

  await assert.rejects(app.transactions.query({ accountKey: "bank" }), /ledger is not open/);
  await app.book.open();
  const snapshot = app.book.get();
  const query = { accountKey: "bank", currency: "CNY", limit: 1, cursor: nextCursor };
  const page = await app.transactions.query(query);
  assert.deepEqual(page.transactions.map(({ id }) => id), [id(1)]);
  assert.equal(page.nextCursor, nextCursor);
  await assert.rejects(app.transactions.query({ limit: 201 }));
  await assert.rejects(app.transactions.query({ book: "other" }));
  await assert.rejects(app.transactions.query({ from: "2026-02-02", to: "2026-02-01" }));
  assert.deepEqual(calls, [query]);
  assert.deepEqual(Object.keys(snapshot.view).sort(), ["pending", "pendingCount"]);
  assert.strictEqual(app.book.get(), snapshot);
});

test("App 返回分类的原始记录，仅更新变化分类的引用", async (context) => {
  const book = memoryBook("repo-meta", [], [
    { type: "accounts", key: "bank", value: { type: "asset", name: "现金", provider: { id: 2 } } },
    { type: "tags", key: "dining", value: { name: "餐饮", typeKey: "purpose" } },
    { type: "widget", key: "future", value: ["new format", 12] },
    { type: "custom-settings", key: "theme", value: { color: "blue" } },
    { type: "system", key: "webdavDirectory", value: "internal" },
  ]);
  const app = new App(book.name, async () => book);
  context.after(() => app.book.close());
  const emptyAccounts = app.meta.get("accounts");
  assert.deepEqual(emptyAccounts, {});
  assert.deepEqual(app.meta.get("currency"), {});
  await app.book.open();
  const accounts = app.meta.get("accounts");
  const tags = app.meta.get("tags");
  assert.deepEqual(tags, { dining: { name: "餐饮", typeKey: "purpose" } });
  assert.deepEqual(app.meta.get("widget"), { future: ["new format", 12] });
  assert.deepEqual(app.meta.get("custom-settings"), { theme: { color: "blue" } });
  assert.deepEqual(app.meta.get("system"), {});
  const seen = [];
  const unsubscribe = app.subscribe(() => seen.push(app.meta.get("accounts")));
  await app.events.append(setTransaction(1));
  assert.strictEqual(app.meta.get("accounts"), accounts);
  await app.meta.save("accounts", "bank", ({ bank }) => ({ ...bank, name: "备用金" }));
  assert.deepEqual(app.meta.get("accounts"), { bank: { type: "asset", name: "备用金", provider: { id: 2 } } });
  assert.strictEqual(seen.at(-1), app.meta.get("accounts"));
  assert.strictEqual(app.meta.get("tags"), tags);
  unsubscribe();
  app.book.close();
  assert.strictEqual(app.meta.get("accounts"), emptyAccounts);
});

test("关闭后忽略旧的打开结果，随后可以安全重新打开", async (context) => {
  const stale = memoryBook("repo-reopen");
  const active = memoryBook(stale.name, [event(10, setTransaction(2))]);
  let finishOpening;
  const slowOpen = new Promise((resolve) => { finishOpening = resolve; });
  let attempt = 0;
  const app = new App(stale.name, () => ++attempt === 1 ? slowOpen : Promise.resolve(active));
  context.after(() => app.book.close());

  const first = app.book.open();
  assert.strictEqual(app.book.open(), first);
  await Promise.resolve();
  app.book.close();
  await app.book.open();
  finishOpening(stale);
  await first;

  assert.equal(app.book.get().status, "ready");
  assert.equal((await app.transactions.query()).transactions[0].id, id(2));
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
  const app = new App(book.name, async () => book);
  await app.book.open();
  const writing = app.events.append(setTransaction(1));
  await assert.rejects(app.events.append(setTransaction(2)), /current ledger operation/);
  app.book.close();
  const closed = app.book.get();
  assert.equal(closed.status, "closed");
  assert(!book.closed);
  finish();
  await writing;
  assert(book.closed);
  assert.strictEqual(app.book.get(), closed);
});

test("同账本同步元数据和交易通知，元数据保存无需刷新交易查询", { timeout: 2000 }, async (context) => {
  const backing = [];
  const metadata = [];
  const open = async (name) => memoryBook(name, backing, metadata);
  const source = new App("repo-broadcast", open);
  const peer = new App("repo-broadcast", open);
  context.after(() => { source.book.close(); peer.book.close(); });
  await Promise.all([source.book.open(), peer.book.open()]);
  function peerChanged(when) {
    return new Promise((resolve) => {
      const unsubscribe = peer.subscribe(() => {
        if (when()) {
          unsubscribe();
          resolve();
        }
      });
    });
  }

  const initialVersion = peer.book.get().transactionVersion;
  const metaChanged = peerChanged(() => peer.meta.get("tags").dining?.name === "餐饮");
  await source.meta.save("tags", "dining", () => ({ name: "餐饮" }));
  await metaChanged;
  assert.equal(source.book.get().transactionVersion, initialVersion);
  assert.equal(peer.book.get().transactionVersion, initialVersion);

  const updated = peerChanged(() => peer.book.get().transactionVersion > initialVersion);
  await source.events.append(setTransaction(1));
  await updated;
  assert.equal(peer.book.get().view.pendingCount, 1);
  assert.equal((await peer.transactions.query()).transactions[0].id, id(1));
});

test("WebDAV 测试与同步失败通过日志事件通知，账本仍可继续使用", async (context) => {
  const book = memoryBook("repo-log");
  const app = new App(book.name, async () => book);
  context.after(() => app.book.close());
  await app.book.open();
  const logs = [];
  context.after(app.on("sync-log", (entry) => logs.push(entry)));

  const config = { root: "invalid URL", username: "", password: "" };
  await assert.rejects(app.sync.testConnection(config));
  assert.equal(logs.length, 1);
  assert.equal(logs[0].step, "Connection test failed");
  assert.equal(logs[0].level, "error");
  await assert.rejects(app.sync.run(config));
  assert.equal(logs.at(-1).step, "Sync stopped");
  assert.equal(logs.at(-1).level, "error");
  assert.equal(app.book.get().status, "ready");
  assert.equal(app.book.get().operation, null);
  await app.events.append(setTransaction(1));
  assert.equal(app.book.get().view.pendingCount, 1);
});
