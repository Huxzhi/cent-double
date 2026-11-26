import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { event, id, setTransaction } from "../../../test/ledger-fixtures.mjs";
import { loadSource } from "../../../test/load-source.mjs";

const [{ syncBook }, { RemoteRequestError }] = await loadSource(
  "/src/data/sync/sync-book.ts", "/src/data/sync/remote.ts",
);

function localStore(...events) {
  let snapshot = { events, syncState: [], meta: [] };
  return {
    name: "test",
    async withSyncLock(work) { return work(); },
    async read() { return structuredClone(snapshot); },
    async update(edit) {
      const next = structuredClone(snapshot);
      const result = edit(next);
      snapshot = next;
      return result;
    },
  };
}

function remoteStore(mode = "strong") {
  const files = new Map();
  const operations = [];
  let beforeWrite;
  let afterWrite;

  function etag(text) {
    if (mode === "none") return null;
    const hash = createHash("sha256").update(text).digest("hex");
    return `${mode === "weak" ? "W/" : ""}"${hash}"`;
  }

  function list() {
    return Promise.resolve([...files].map(([name, text]) => ({ name, etag: etag(text), collection: false })));
  }

  return {
    files, operations, list, ensureBook: list,
    directory: "https://fixture.invalid/books/test/",
    nextWrite({ before, after }) { beforeWrite = before; afterWrite = after; },
    async get(name) {
      operations.push({ method: "GET", name });
      const text = files.get(name);
      if (text === undefined) throw new RemoteRequestError(404, "GET", name);
      return { text, etag: etag(text) };
    },
    async put(name, text, base) {
      operations.push({ method: "PUT", name, base });
      if (name.startsWith("events-")) {
        const callback = beforeWrite;
        beforeWrite = undefined;
        callback?.();
      }
      const current = files.get(name);
      if ((base === null && current !== undefined) || (base?.startsWith('"') && (current === undefined || etag(current) !== base))) {
        throw new RemoteRequestError(412, "PUT", name);
      }
      files.set(name, text);
      if (name.startsWith("events-")) {
        const callback = afterWrite;
        afterWrite = undefined;
        callback?.();
      }
    },
  };
}

const ignoreLogs = () => {};
const eventFile = "events-0";
const uploadRows = (remote) => JSON.parse(remote.files.get(eventFile));
const seed = (number, transaction) => ({ id: id(number), changes: [setTransaction(transaction)] });
const recordsFor = (meta, group) => Object.fromEntries(meta.filter(({ type }) => type === group).map(({ key, value }) => [key, value]));

test("下载任意 meta 分组并按文件提交版本，坏文件保留原有数据和版本", async () => {
  const remote = remoteStore("none");
  const local = localStore();
  const original = JSON.stringify({ dining: { name: "餐饮" } });
  const updated = JSON.stringify({ dining: { name: "聚餐" } });
  const custom = JSON.stringify({ theme: { color: "blue" } });
  const version = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;
  remote.files.set("meta-tags", original);
  remote.files.set("meta-custom-settings", custom);
  await syncBook(local, remote, ignoreLogs);
  const prior = await local.read();
  assert.deepEqual(prior.syncState, [
    { file: "meta-tags", version: version(original) },
    { file: "meta-custom-settings", version: version(custom) },
  ]);
  assert.equal(prior.meta.find(({ type }) => type === "custom-settings").value.color, "blue");

  remote.files.set("meta-tags", updated);
  remote.files.set("meta-custom-settings", "[]");
  await assert.rejects(syncBook(local, remote, ignoreLogs), /keyed JSON object: meta-custom-settings/);
  assert.deepEqual(await local.read(), prior);

  remote.files.set("meta-custom-settings", custom);
  await syncBook(local, remote, ignoreLogs);
  const next = await local.read();
  assert.equal(next.meta.find(({ type }) => type === "tags").value.name, "聚餐");
  assert.equal(next.syncState.find(({ file }) => file === "meta-tags").version, version(updated));
});

test("同步按 key 上传未知分组的原始记录并保留远端其他记录", async () => {
  const remote = remoteStore();
  const local = localStore();
  remote.files.set("meta-custom-settings", JSON.stringify({ remote: { mode: true }, color: 12 }));
  await local.update(({ meta }) => meta.push({ type: "custom-settings", key: "color", value: ["blue", null], pending: true }));
  await syncBook(local, remote, ignoreLogs);
  const expected = { remote: { mode: true }, color: ["blue", null] };
  assert.deepEqual(JSON.parse(remote.files.get("meta-custom-settings")), expected);
  const { meta } = await local.read();
  assert.deepEqual(recordsFor(meta, "custom-settings"), expected);
  assert(!meta.some(({ pending }) => pending));
});

test("账户按 key 合并到 meta-accounts，版本竞争时保留其他设备的修改", async () => {
  const remote = remoteStore();
  remote.files.set("meta-account", JSON.stringify({ bank: { type: "asset", name: "旧名" }, child: { type: "asset", parentKey: "bank" } }));
  remote.files.set("meta-accounts", JSON.stringify({ bank: { type: "asset", name: "远端" } }));
  const local = localStore();
  await local.update((snapshot) => {
    snapshot.meta.push({ type: "accounts", key: "bank", value: { type: "asset", name: "本机", icon: "wallet" }, pending: true });
  });
  const originalPut = remote.put;
  let raced = false;
  remote.put = async (name, ...args) => {
    if (name === "meta-accounts" && !raced) {
      raced = true;
      remote.files.set(name, JSON.stringify({ ...JSON.parse(remote.files.get(name)), cash: { type: "asset" } }));
    }
    await originalPut(name, ...args);
  };
  await syncBook(local, remote, ignoreLogs);
  assert.deepEqual(JSON.parse(remote.files.get("meta-accounts")), {
    bank: { type: "asset", name: "本机", icon: "wallet" },
    cash: { type: "asset" },
    child: { type: "asset", parentKey: "bank" },
  });
  assert(!remote.operations.some(({ method, name }) => method === "PUT" && name === "meta-account"));
  const { meta } = await local.read();
  assert(!meta.some(({ pending }) => pending));
  assert.equal(meta.filter(({ type }) => type === "accounts").length, 3);
});

test("账户上传回执丢失后通过回读确认，不重复上传", async () => {
  const remote = remoteStore();
  const local = localStore();
  await local.update((snapshot) => {
    snapshot.meta.push({ type: "accounts", key: "custom", value: { type: "income", name: "兼职" }, pending: true });
  });
  const originalPut = remote.put;
  remote.put = async (name, ...args) => {
    await originalPut(name, ...args);
    throw new Error("lost account response");
  };
  await assert.rejects(syncBook(local, remote, ignoreLogs), /lost account response/);
  assert((await local.read()).meta.some(({ pending }) => pending));
  await syncBook(local, remote, ignoreLogs);
  assert(!(await local.read()).meta.some(({ pending }) => pending));
  assert.equal(remote.operations.filter(({ method, name }) => method === "PUT" && name === "meta-accounts").length, 1);
});

test("meta-widget 合并本机脚本修改和远端图表定义，并回读确认", async () => {
  const remote = remoteStore();
  const local = localStore();
  const card = { key: "counter", title: "每月笔数", blocks: ["count"] };
  const { key, ...original } = card;
  remote.files.set("meta-widget", JSON.stringify({
    [key]: original,
    trend: { title: "月度支出", chart: { type: "line", metric: "cashflow", interval: "month", series: ["expense"] } },
  }));
  const renamed = { title: "月度交易", script: "// ==UserScript==\n// @version 1.0\n// @grant read:transactions\n// ==/UserScript==\nctx.render(String(ctx.transactions.length));" };
  await local.update((snapshot) => {
    snapshot.meta.push({ type: "widget", key, value: renamed, pending: true });
  });
  await syncBook(local, remote, ignoreLogs);
  assert.deepEqual(JSON.parse(remote.files.get("meta-widget")).counter, renamed);
  const { meta } = await local.read();
  assert.deepEqual(recordsFor(meta, "widget")[key], renamed);
  assert.deepEqual(recordsFor(meta, "widget").trend.chart,
    { type: "line", metric: "cashflow", interval: "month", series: ["expense"] });
  assert(!meta.some(({ pending }) => pending));
  await syncBook(local, remote, ignoreLogs);
  assert.equal(remote.operations.filter(({ method, name }) => method === "PUT" && name === "meta-widget").length, 1);
});

test("小组件默认脚本只填补远端缺项，同 ID 已有脚本优先采用远端", async () => {
  const remote = remoteStore();
  const local = localStore();
  const defaultTrend = { title: "总体收支趋势", script: "// packaged trend" };
  const defaultPie = { title: "支出构成", script: "// packaged pie" };
  const editedTrend = { title: "我的趋势", script: "// edited elsewhere" };
  const custom = { title: "自定义", script: "// another widget" };
  remote.files.set("meta-widget", JSON.stringify({ "builtin:cashflow-trend": editedTrend, custom }));
  await local.update(({ meta }) => meta.push(
    { type: "widget", key: "builtin:cashflow-trend", value: defaultTrend, pending: "insert" },
    { type: "widget", key: "builtin:expense-pie", value: defaultPie, pending: "insert" },
  ));
  await syncBook(local, remote, ignoreLogs);
  const expected = { "builtin:cashflow-trend": editedTrend, "builtin:expense-pie": defaultPie, custom };
  assert.deepEqual(JSON.parse(remote.files.get("meta-widget")), expected);
  const applied = (await local.read()).meta.filter(({ type }) => type === "widget");
  assert.deepEqual(recordsFor(applied, "widget"), expected);
  assert(applied.every(({ pending }) => pending === undefined));
  await syncBook(local, remote, ignoreLogs);
  assert.equal(remote.operations.filter(({ method, name }) => method === "PUT" && name === "meta-widget").length, 1);
});

test("小组件删除同步给已有定义的设备，重新添加自带脚本后可同步恢复", async () => {
  const remote = remoteStore();
  const first = localStore();
  const other = localStore();
  const key = "builtin:expense-pie";
  const widget = { title: "支出构成", script: "// packaged script" };
  remote.files.set("meta-widget", JSON.stringify({ [key]: widget }));
  await syncBook(first, remote, ignoreLogs);
  await syncBook(other, remote, ignoreLogs);

  await first.update(({ meta }) => Object.assign(meta.find((row) => row.type === "widget"), { value: null, pending: true }));
  await syncBook(first, remote, ignoreLogs);
  await syncBook(other, remote, ignoreLogs);
  assert.deepEqual(JSON.parse(remote.files.get("meta-widget")), { [key]: null });
  assert.deepEqual(recordsFor((await other.read()).meta, "widget"), { [key]: null });
  assert.equal(remote.operations.filter(({ method, name }) => method === "PUT" && name === "meta-widget").length, 1);

  await other.update(({ meta }) => Object.assign(meta.find((row) => row.type === "widget"), { value: widget, pending: true }));
  await syncBook(other, remote, ignoreLogs);
  await syncBook(first, remote, ignoreLogs);
  assert.deepEqual(recordsFor((await first.read()).meta, "widget"), { [key]: widget });
});

test("默认小组件升级仅替换远端仍匹配原记录的脚本", async () => {
  const remote = remoteStore();
  const local = localStore();
  const old = { title: "趋势", script: "// @version 1.0" };
  const next = { ...old, script: "// @version 1.1" };
  const edited = { ...old, script: "// @version 1.0\n// edited" };
  remote.files.set("meta-widget", JSON.stringify({ untouched: old, edited, deleted: null }));
  await local.update(({ meta }) => {
    for (const key of ["untouched", "edited", "deleted"]) {
      meta.push({ type: "widget", key, value: next, pending: { ifUnchanged: old } });
    }
  });
  await syncBook(local, remote, ignoreLogs);
  const expected = { untouched: next, edited, deleted: null };
  assert.deepEqual(JSON.parse(remote.files.get("meta-widget")), expected);
  const { meta } = await local.read();
  assert.deepEqual(recordsFor(meta, "widget"), expected);
  assert(meta.every(({ pending }) => pending === undefined));
});

test("视图顺序、筛选条件和组件顺序通过 meta-analysis 同步到另一个设备", async () => {
  const remote = remoteStore();
  const local = localStore();
  const other = localStore();
  const view = {
    key: id(100),
    title: "银行卡支出",
    kind: "expense",
    accountKey: "bank",
    period: { unit: "custom", from: "2026-11-01" },
    tagKey: "travel",
    widgets: [{ type: "block", key: "postingTotals" }, { type: "widget", key: id(101) }, { type: "block", key: "count" }],
  };
  const order = [view.key, "byKind", "overview", "postingTotals"];
  const builtIn = { key: "overview", widgets: [{ type: "block", key: "count" }] };
  const expected = Object.fromEntries([view, builtIn].map(({ key, ...value }) => [key, value]));
  expected["@order"] = order;
  await local.update(({ meta }) => meta.push(...Object.entries(expected).map(([key, value]) => ({ type: "analysis", key, value, pending: true }))));
  await syncBook(local, remote, ignoreLogs);
  assert(!(await local.read()).meta.some(({ pending }) => pending));
  await syncBook(other, remote, ignoreLogs);
  const { meta } = await other.read();
  assert.deepEqual(recordsFor(meta, "analysis"), expected);
  assert.equal(remote.operations.filter(({ method, name }) => method === "PUT" && name === "meta-analysis").length, 1);
});

test("同步保留小组件的旧字段和当前 UI 无法识别的定义", async () => {
  const remote = remoteStore();
  const local = localStore();
  const other = localStore();
  const legacy = {
    title: "交易笔数",
    page: "ledger",
    enabled: true,
    blocks: ["count"],
    kind: "expense",
    accountKey: "bank",
    currency: "CNY",
    tagKey: "travel",
    period: { unit: "custom", from: "2026-11-01", to: "2026-11-18" },
  };
  const unknownChart = { title: "新版组件", chart: { type: "matrix", dimensions: ["day", "hour"] } };
  const localCard = { ...legacy, title: "本机图表" };
  remote.files.set("meta-widget", JSON.stringify({ remoteCard: legacy, future: unknownChart }));
  await local.update(({ meta }) => meta.push({ type: "widget", key: "localCard", value: localCard, pending: true }));
  await syncBook(local, remote, ignoreLogs);
  await syncBook(other, remote, ignoreLogs);
  const expected = { remoteCard: legacy, future: unknownChart, localCard };
  assert.deepEqual(JSON.parse(remote.files.get("meta-widget")), expected);
  assert.deepEqual(recordsFor((await other.read()).meta, "widget"), expected);
  assert.deepEqual(recordsFor((await local.read()).meta, "widget"), expected);
  assert.equal(remote.operations.filter(({ method, name }) => method === "PUT" && name === "meta-widget").length, 1);
});

test("同步保留未使用的未知币种定义，币种精度变化时重新校验已缓存交易", async () => {
  const remote = remoteStore();
  const local = localStore();
  const future = { name: "某种点数", unit: { scale: 3 } };
  const currencies = { CNY: { name: "人民币", decimals: 2, symbol: "¥" }, future };
  remote.files.set("meta-currency", JSON.stringify(currencies));
  remote.files.set(eventFile, JSON.stringify([seed(30, 3)]));
  await syncBook(local, remote, ignoreLogs);
  const before = await local.read();
  assert.deepEqual(recordsFor(before.meta, "currency"), currencies);
  const count = remote.operations.filter(({ name }) => name === eventFile).length;

  remote.files.set("meta-currency", JSON.stringify({ ...currencies, CNY: { ...currencies.CNY, decimals: 0 } }));
  await assert.rejects(syncBook(local, remote, ignoreLogs), /Too many decimal places for CNY/);
  assert.deepEqual(await local.read(), before);
  assert.equal(remote.operations.filter(({ name }) => name === eventFile).length, count);
});

test("下载远端前缀后追加待确认事件，回读后才写正式下标", async () => {
  const remote = remoteStore();
  remote.files.set(eventFile, JSON.stringify([seed(30, 3)]));
  const local = localStore(event(31, setTransaction(4)));
  await syncBook(local, remote, ignoreLogs);
  assert.deepEqual(uploadRows(remote).map(({ id }) => id), [id(30), id(31)]);
  const snapshot = await local.read();
  assert.deepEqual(snapshot.events.map(({ status, index }) => [status, index]), [["uploaded", 0], ["uploaded", 1]]);
  assert.equal(snapshot.syncState.find(({ file }) => file === eventFile).uploadBaseVersion, undefined);
  const last = remote.operations.length;
  await syncBook(local, remote, ignoreLogs);
  assert(!remote.operations.slice(last).some(({ name }) => name === eventFile));
});

test("收到 412 后重下远端，按新末尾分配正式下标", async () => {
  const remote = remoteStore();
  remote.files.set(eventFile, JSON.stringify([seed(30, 3)]));
  const local = localStore(event(31, setTransaction(4)));
  remote.nextWrite({ before: () => remote.files.set(eventFile, JSON.stringify([seed(30, 3), seed(32, 5)])) });
  await syncBook(local, remote, ignoreLogs);
  assert.deepEqual(uploadRows(remote).map(({ id }) => id), [id(30), id(32), id(31)]);
  assert.equal((await local.read()).events.find((row) => row.id === id(31)).index, 2);
});

test("末块满 1000 条后，将后续事件写入 events-1000", async () => {
  const remote = remoteStore();
  remote.files.set(eventFile, JSON.stringify(Array.from({ length: 999 }, (_, index) => seed(index + 10, index + 2010))));
  const local = localStore(event(1010, setTransaction(3010)), event(1011, setTransaction(3011)));
  await syncBook(local, remote, ignoreLogs);
  assert.equal(uploadRows(remote).length, 1000);
  assert.deepEqual(JSON.parse(remote.files.get("events-1000")).map(({ id }) => id), [id(1011)]);
  const rows = (await local.read()).events;
  assert.deepEqual(rows.filter(({ id: eventId }) => [id(1010), id(1011)].includes(eventId)).map(({ index }) => index), [999, 1000]);
});

for (const mode of ["weak", "none"]) {
  test(`${mode === "weak" ? "弱 ETag" : "无 ETag"} 时先核对内容，PUT 响应丢失后按事件 ID 恢复`, async () => {
    const remote = remoteStore(mode);
    remote.files.set(eventFile, JSON.stringify([seed(30, 3)]));
    const local = localStore(event(31, setTransaction(4)));
    remote.nextWrite({ after: () => { throw new Error("lost response"); } });
    await assert.rejects(syncBook(local, remote, ignoreLogs), /lost response/);
    const snapshot = await local.read();
    assert.equal(snapshot.events.find((row) => row.id === id(31)).status, "uploading");
    assert.match(snapshot.syncState.find(({ file }) => file === eventFile).uploadBaseVersion, /^sha256:/);
    await syncBook(local, remote, ignoreLogs);
    assert.deepEqual(uploadRows(remote).map(({ id }) => id), [id(30), id(31)]);
    const writes = remote.operations.filter(({ method, name }) => method === "PUT" && name === eventFile);
    assert.equal(writes.length, 1);
    assert.match(writes[0].base, /^sha256:/);
    assert.equal((await local.read()).events.find((row) => row.id === id(31)).status, "uploaded");
  });
}

test("无条件写入结果不明且原文件后续变化时，保留预留事件，避免覆盖远端文件", async () => {
  const remote = remoteStore("none");
  remote.files.set(eventFile, JSON.stringify([seed(30, 3)]));
  const local = localStore(event(31, setTransaction(4)));
  remote.nextWrite({ before: () => { throw new Error("unknown response"); } });
  await assert.rejects(syncBook(local, remote, ignoreLogs), /unknown response/);
  remote.files.set(eventFile, JSON.stringify([seed(30, 3), seed(32, 5)]));
  await assert.rejects(syncBook(local, remote, ignoreLogs), /original remote file or position/);
  assert.deepEqual(uploadRows(remote).map(({ id }) => id), [id(30), id(32)]);
  assert.equal((await local.read()).events.find((row) => row.id === id(31)).status, "uploading");
  assert.equal(remote.operations.filter(({ method, name }) => method === "PUT" && name === eventFile).length, 1);
});

test("远端返回预览错误正文时，保留本机已确认和待确认事件", async () => {
  const remote = remoteStore();
  remote.files.set(eventFile, "Failed to fetch preview: HTTP 403");
  const local = localStore(event(30, setTransaction(3), 0), event(31, setTransaction(4)));
  const original = await local.read();
  await assert.rejects(syncBook(local, remote, ignoreLogs), /did not return valid JSON for events-0/);
  assert.deepEqual(await local.read(), original);
  assert(!remote.operations.some(({ method }) => method === "PUT"));
});
