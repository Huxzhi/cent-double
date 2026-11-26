import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../../../../test/load-source.mjs";

const [{ timelineItems, summarizeTimelineDays, timelineDateFormatter }, { formatDecimal }] = await loadSource(
  "/src/app/components/transactions/timeline/timeline-days.ts", "/src/reports/decimal-amount.ts",
);

const accounts = [
  { key: "bank", type: "asset" }, { key: "cash", type: "asset" },
  { key: "food", type: "expense" }, { key: "salary", type: "income" },
];
const posting = (accountKey, side, amount, currency = "CNY") => ({ accountKey, side, amount, currency });
const row = (id, time, ...postings) => ({ id, time, postings });
const format = (value) => formatDecimal(value, new Intl.NumberFormat("en"));

test("时间线跨天延续，只有全部分页的最后一笔显示终点", () => {
  const rows = [row("a", "2026-11-22T12:00:00+08:00"), row("b", "2026-11-21T12:00:00+08:00")];
  assert.deepEqual(timelineItems(rows, true).filter((item) => item.row).map(({ last }) => last), [false, false]);
  assert.deepEqual(timelineItems(rows, false).filter((item) => item.row).map(({ last }) => last), [false, true]);
  const continued = [...rows, row("c", "2026-11-21T11:00:00+08:00")];
  assert.equal(timelineItems(continued, false).filter((item) => item.date).length, 2);
  assert.deepEqual(timelineItems([], false), []);
});

test("按原当地日期精确汇总收支和退款，币种分开，转账收支为零", () => {
  const rows = [
    row("a", "2026-11-22T00:30:00+14:00", posting("food", "debit", "9007199254740993.11"), posting("bank", "credit", "9007199254740993.11")),
    row("b", "2026-11-22T12:00:00+08:00", posting("food", "credit", "0.10"), posting("bank", "debit", "0.10")),
    row("c", "2026-11-22T13:00:00+08:00", posting("salary", "credit", "20.40"), posting("bank", "debit", "20.40")),
    row("d", "2026-11-22T15:00:00+08:00", posting("food", "debit", "500", "JPY"), posting("bank", "credit", "500", "JPY")),
    row("e", "2026-11-21T23:30:00-10:00", posting("bank", "credit", "15", "USD"), posting("cash", "debit", "15", "USD")),
  ];
  const totals = summarizeTimelineDays(rows, accounts);
  assert.deepEqual(totals.get("2026-11-22").map(({ currency, expense, income }) => [currency, format(expense), format(income)]), [
    ["CNY", "9,007,199,254,740,993.01", "20.4"], ["JPY", "500", "0"],
  ]);
  assert.deepEqual(totals.get("2026-11-21").map(({ currency, expense, income }) => [currency, format(expense), format(income)]), [
    ["USD", "0", "0"],
  ]);
});

test("混合时区导致同一天分段出现时，每个日期标题使用同一日合计", () => {
  const rows = [
    row("a", "2026-11-22T23:00:00-10:00", posting("food", "debit", "1.10")),
    row("b", "2026-11-23T11:00:00+14:00", posting("food", "debit", "9")),
    row("c", "2026-11-22T20:00:00+00:00", posting("food", "debit", "2.20")),
  ];
  assert.deepEqual(timelineItems(rows, false).filter((item) => item.date).map(({ date }) => date), ["2026-11-22", "2026-11-23", "2026-11-22"]);
  assert.equal(format(summarizeTimelineDays(rows, accounts).get("2026-11-22")[0].expense), "3.3");
});

test("相对日期使用 Intl 的中英文表达，跨月、跨年和夏令时按日历天计算", () => {
  const zh = timelineDateFormatter("zh", "2027-01-01");
  assert.equal(zh("2027-01-01"), "今天");
  assert.equal(zh("2026-12-31"), "昨天");
  assert.equal(zh("2026-12-30"), "前天");
  assert.equal(zh("2027-01-02"), "明天");
  assert.equal(zh("2027-01-03"), "后天");
  assert.equal(zh("2026-12-29"), new Intl.DateTimeFormat("zh", { dateStyle: "medium", timeZone: "UTC" }).format(new Date("2026-12-29T00:00:00Z")));
  const en = timelineDateFormatter("en", "2026-03-09");
  assert.equal(en("2026-03-09"), "today");
  assert.equal(en("2026-03-08"), "yesterday");
  assert.equal(en("2026-03-07"), "2 days ago");
});
