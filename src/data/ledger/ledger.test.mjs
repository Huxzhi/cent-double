import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../../test/load-source.mjs";
import { event, id, setTransaction } from "../../../test/ledger-fixtures.mjs";

const [{ defaultCurrencies }, { validateChange }, { validateEvents }, projection, events, account, tags, accounts] = await loadSource(
  "/src/domain/currency.ts", "/src/domain/transaction-action.ts", "/src/data/ledger/remote-event.ts",
  "/src/data/ledger/projection.ts", "/src/data/ledger/events.ts",
  "/src/domain/account.ts", "/src/app/store/tags.ts", "/src/data/ledger/accounts.ts",
);
const { projectEvents } = projection;
const { compactPending } = events;
const { accountValue, readAccounts } = account;
const { readTags } = tags;
const { seedAccounts } = accounts;

test("录入选项保留父账户、子账户、归档账户和标签的定义", () => {
  assert.deepEqual(readAccounts({}), []);
  assert.deepEqual(readTags({}), []);
  const records = {
    wallets: { type: "asset", name: "资金账户" },
    cash: { type: "asset", parentKey: "wallets", name: "现金" },
    old: { type: "expense", archived: true },
    salary: { type: "income" },
    future: { type: "unknown" },
  };
  assert.deepEqual(readAccounts(records), [
    { key: "wallets", name: "资金账户", type: "asset" },
    { key: "cash", name: "现金", type: "asset", parentKey: "wallets" },
    { key: "old", type: "expense", archived: true },
    { key: "salary", type: "income" },
  ]);
  assert.deepEqual(readTags({ dining: { name: "餐饮", typeKey: "purpose" }, travel: { name: 12 } }),
    [{ key: "dining", name: "餐饮" }, { key: "travel", name: "travel" }]);
});

test("预设账户以稳定 key 存储，账户可独立记账并禁止循环父级", () => {
  const presets = seedAccounts([]);
  assert.deepEqual(presets.find(({ key }) => key === "bank"), { type: "accounts", key: "bank", value: { type: "asset" } });
  assert.deepEqual(seedAccounts(presets), []);
  const records = Object.fromEntries(presets.map(({ key, value }) => [key, value]));
  const child = accountValue(records, { key: "custom", type: "asset", name: " 子账户 ", parentKey: "bank" });
  assert.deepEqual(child, { type: "asset", name: "子账户", parentKey: "bank" });
  assert.throws(() => accountValue({ ...records, custom: child }, { key: "bank", type: "asset", parentKey: "custom" }), /ancestor/);
  assert.throws(() => accountValue(records, { key: "bank", type: "asset", parentKey: "salary" }), /same account category/);
});

test("账户记录保留自选图标，恢复默认时移除图标字段", () => {
  const account = { key: "custom", type: "asset", name: "旅行现金", icon: "plane" };
  const saved = accountValue({}, account);
  assert.equal(saved.icon, "plane");
  assert.deepEqual(readAccounts({ custom: saved }), [account]);
  assert.deepEqual(accountValue({ custom: { ...saved, externalId: 12 } }, { ...account, icon: undefined }),
    { type: "asset", name: "旅行现金", externalId: 12 });
  assert.deepEqual(readAccounts({ custom: { ...saved, icon: 42 } }), [
    { key: "custom", type: "asset", name: "旅行现金" },
  ]);
});

test("分录逐币种平衡，并受币种精度约束", () => {
  const balanced = setTransaction(1);
  assert.doesNotThrow(() => validateChange(balanced, defaultCurrencies));
  const mixed = structuredClone(balanced);
  mixed.payload.postings[1].currency = "USD";
  assert.throws(() => validateChange(mixed, defaultCurrencies), /do not balance in CNY/);
  assert.throws(() => validateChange(setTransaction(1, { amount: "0.001" }), defaultCurrencies), /decimal places/);
});

test("本机交易操作与远端事件共用分录格式和账务校验", () => {
  const change = setTransaction(1);
  assert.deepEqual(validateChange(change, defaultCurrencies), change);
  assert.deepEqual(validateEvents([{ id: id(10), changes: [change] }], defaultCurrencies), [{ id: id(10), changes: [change] }]);
  assert.throws(() => validateEvents([{ id: id(10), changes: [change, change] }], defaultCurrencies), /Duplicate transaction/);

  const invalid = structuredClone(change);
  invalid.payload.postings[0].amount = "1e3";
  assert.throws(() => validateChange(invalid, defaultCurrencies), /format/);
  assert.throws(() => validateEvents([{ id: id(10), changes: [invalid] }], defaultCurrencies), /format/);
});

test("先投影已确认事件，再叠加本机修改并保留正式下标", () => {
  const confirmed = event(10, setTransaction(1), 0);
  const pending = event(12, setTransaction(1, { amount: "42.00" }));
  const [row] = projectEvents([pending, confirmed]);
  assert.equal(row.id, id(1));
  assert.equal(row.index, 0);
  assert.equal(row.postings[0].amount, "42.00");
  const remove = event(13, { action: "remove", payload: { transactionId: id(1) } });
  assert.deepEqual(projectEvents([pending, remove, confirmed]), []);
});

test("确认更换关联时更新旧关联、新关联和直接变更交易的下标", () => {
  const log = [
    event(10, setTransaction(1), 0),
    event(11, setTransaction(2), 1),
    event(12, setTransaction(3), 2),
    event(13, setTransaction(1, { related: [2] }), 3),
    event(14, setTransaction(1, { related: [3] }), 4),
  ];
  const rows = new Map(projectEvents(log).map((row) => [row.id, row]));
  assert.deepEqual([...rows.values()].map(({ index }) => index), [4, 4, 4]);
  assert.equal(rows.get(id(2)).postings[0].amount, "35.00");
  assert.deepEqual(rows.get(id(1)).relatedTransactionIds, [id(3)]);
  assert.equal(rows.get(id(3)).relatedTransactionIds, undefined);
});

test("连续编辑可以压缩，各次关联变化单独保留", () => {
  const queue = [
    event(10, setTransaction(1, { amount: "10.00" })),
    event(11, setTransaction(1, { amount: "20.00" })),
    event(12, setTransaction(1, { related: [2] })),
    event(13, setTransaction(1, { related: [3] })),
  ];
  const { kept, discarded } = compactPending(queue);
  assert.deepEqual(kept.map(({ id }) => id), [id(11), id(12), id(13)]);
  assert.deepEqual(discarded, [id(10)]);
  assert.deepEqual(projectEvents(kept), projectEvents(queue));
});
