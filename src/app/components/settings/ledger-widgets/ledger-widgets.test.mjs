import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../../../../test/load-source.mjs";
import { setTransaction } from "../../../../../test/ledger-fixtures.mjs";

const [{ ledgerWidgetRange, ledgerWidgetFilters }, { filterReportTransactions, summarizeReport },
  { ledgerWidgetPreference, widgetsForBook }, { defaultWidgetScripts }, { readWidgetReport }] = await loadSource(
  "/src/app/components/settings/ledger-widgets/ledger-widget-filters.ts",
  "/src/reports/report-data.ts",
  "/src/app/store/ledger-widgets.ts",
  "/src/app/store/widget.ts",
  "/src/reports/widget-report.ts",
);

test("流水小组件的日期预设按本地日历计算，最近 N 天包含今天", () => {
  const today = "2025-01-01";
  assert.deepEqual(ledgerWidgetRange("thisWeek", today), { from: "2024-12-30", to: "2025-01-05" });
  assert.deepEqual(ledgerWidgetRange("thisMonth", "2024-02-10"), { from: "2024-02-01", to: "2024-02-29" });
  assert.deepEqual(ledgerWidgetRange("thisYear", today), { from: "2025-01-01", to: "2025-12-31" });
  assert.deepEqual(ledgerWidgetRange("last30Days", today), { from: "2024-12-03", to: "2025-01-01" });
  assert.deepEqual(ledgerWidgetRange("last7Days", today), { from: "2024-12-26", to: "2025-01-01" });
});

test("收支合计以单视图逐币种显示最近 7 天的支出和收入，退款冲减支出", async () => {
  const filters = ledgerWidgetFilters({ period: "last7Days" }, "2026-12-01");
  const accounts = [{ key: "food", type: "expense" }, { key: "salary", type: "income" }];
  const transaction = (time, accountKey, side, amount, currency) => ({
    time, postings: [{ accountKey, side, amount, currency }],
  });
  const transactions = filterReportTransactions([
    transaction("2026-11-24T23:59:00-10:00", "food", "debit", "100", "CNY"),
    transaction("2026-11-25T00:00:00+14:00", "food", "debit", "9007199254740993.11", "CNY"),
    transaction("2026-12-01T23:59:00-10:00", "food", "credit", "0.10", "CNY"),
    transaction("2026-12-01T12:00:00+08:00", "food", "debit", "10.00", "USD"),
    transaction("2026-12-01T12:00:00+08:00", "salary", "credit", "40", "USD"),
    transaction("2026-12-01T12:00:00+08:00", "wallet", "credit", "500", "JPY"),
    transaction("2026-12-02T00:00:00+14:00", "salary", "credit", "80", "USD"),
  ], filters);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const run = new AsyncFunction("ctx", defaultWidgetScripts.accountTotals.script);
  let html;
  let views;
  await run({
    locale: "zh-CN", widgetTitle: "收支合计", escape: String,
    views: (value) => { views = value; },
    render: (value) => { html = value; },
    report: (query) => readWidgetReport(query, transactions, accounts),
  });
  assert.equal(views, null);
  assert.match(html, /<li style="--expense-share: 100%">\s*<strong class="expense"><span class="sr-only">支出 <\/span>9,007,199,254,740,993\.01<\/strong>\s*<span class="currency">CNY<\/span>\s*<strong class="income"><span class="sr-only">收入 <\/span>0<\/strong>/);
  assert.match(html, /<li style="--expense-share: 20%">\s*<strong class="expense"><span class="sr-only">支出 <\/span>10<\/strong>\s*<span class="currency">USD<\/span>\s*<strong class="income"><span class="sr-only">收入 <\/span>40<\/strong>/);
  assert.doesNotMatch(html, /JPY/);
});

test("流水小组件自定义范围包含起止日，并按同一分录的账户和币种汇总", () => {
  const widget = {
    id: "custom",
    widgetKey: "expense-chart",
    enabled: true,
    period: { unit: "custom", from: "2026-11-17", to: "2026-11-18" },
    accountKey: "bank",
    currency: "CNY",
    kind: "expense",
    tagKey: "home",
  };
  const row = { ...setTransaction(1).payload, tags: ["home"] };
  const transactions = filterReportTransactions([
    { ...row, time: "2026-11-17T00:00:00+14:00" },
    { ...row, time: "2026-11-18T23:59:00-10:00" },
    { ...row, time: "2026-11-19T00:00:00+14:00" },
    { ...row, tags: [] },
  ], ledgerWidgetFilters(widget, "2026-12-01"));
  const data = summarizeReport(transactions, true);
  assert.equal(data.count, 2);
  assert.deepEqual(data.postings.map(({ accountKey }) => accountKey), ["bank", "bank"]);
  assert.deepEqual(ledgerWidgetPreference.parse(widget), widget);
  assert.throws(() => ledgerWidgetPreference.parse({ ...widget, period: { unit: "custom", from: "2026-11-19", to: "2026-11-18" } }));
  assert.deepEqual(widgetsForBook({ home: [widget] }, "home"), [widget]);
  assert.deepEqual(widgetsForBook({ home: [widget] }, "work"), []);
});
