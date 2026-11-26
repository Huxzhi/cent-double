import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../test/load-source.mjs";
import { setTransaction } from "../../test/ledger-fixtures.mjs";

const [{ analysisRange, calendarChoices }, { filterReportTransactions }, { calendarRange }, analysis] = await loadSource(
  "/src/reports/analysis-periods.ts", "/src/reports/report-data.ts", "/src/reports/local-day.ts", "/src/app/store/analysis.ts",
);

test("分析 Store 提供内置视图和默认周期，并校验视图和顺序后保存", async () => {
  const { analysisViewChoices, defaultAnalysisPeriod, readAnalysis, saveAnalysisView, saveAnalysisOrder } = analysis;
  assert.deepEqual(defaultAnalysisPeriod, { unit: "month", pick: 0 });
  assert.deepEqual(readAnalysis({ "@order": ["overview", "overview"], future: { widgets: [] } }), { views: [], order: [] });
  const records = {};
  const repository = {
    async updateMeta(type, key, edit) {
      assert.equal(type, "analysis");
      records[key] = edit(records);
    },
  };
  const widgets = [{ type: "block", key: "byKind" }];
  await saveAnalysisView(repository, { key: "custom", title: "  本月餐饮  ", widgets });
  await saveAnalysisOrder(repository, ["custom", "postingTotals"]);
  await assert.rejects(saveAnalysisView(repository, { key: "untitled", widgets }), /Enter a view name/);
  await assert.rejects(saveAnalysisOrder(repository, ["custom", "custom"]));
  assert.deepEqual(records, { custom: { title: "本月餐饮", widgets }, "@order": ["custom", "postingTotals"] });

  const choices = analysisViewChoices(readAnalysis(records), (label) => label);
  assert.deepEqual(choices.map(({ key }) => key), ["custom", "postingTotals", "overview", "byKind"]);
  assert.deepEqual(choices[2].config.widgets.map(({ key }) => key), ["builtin:cashflow-trend", "builtin:expense-pie", "count", "byKind"]);
});

test("周从周一到周日，跨年和闰月仍产生正确边界", () => {
  const week = { unit: "week", pick: 0 };
  const sundays = calendarChoices(week, [], "2025-01-01").map(({ to }) => to);
  assert.deepEqual(sundays, ["2025-01-05", "2024-12-29", "2024-12-22"]);
  assert.deepEqual(calendarRange("week", 0, sundays[0]), { from: "2024-12-30", to: "2025-01-05" });
  assert.deepEqual(calendarRange("month", 1, "2024-03-31"), { from: "2024-02-01", to: "2024-02-29" });
});

test("月和年按实际交易日期补充历史周期，每个周期只出现一次", () => {
  const days = ["2024-12-04", "2024-12-18", "2024-10-01", "2024-10-02", "2023-01-31"];
  const today = "2025-01-02";
  assert.deepEqual(calendarChoices({ unit: "month", pick: 1 }, days, today).map(({ from }) => from),
    ["2025-01-01", "2024-12-01", "2024-10-01", "2023-01-01"]);
  assert.deepEqual(calendarChoices({ unit: "year", pick: 0 }, days, today).map(({ from }) => from),
    ["2025-01-01", "2024-01-01", "2023-01-01"]);
});

test("自定义日期可分别放开边界，统计使用交易记录中的原日期", () => {
  const time = "2026-11-18T23:50:00-10:00";
  const transaction = { ...setTransaction(1).payload, time };
  assert.equal(filterReportTransactions([transaction], analysisRange({ unit: "custom", to: "2026-11-18" })).length, 1);
  assert.equal(filterReportTransactions([transaction], analysisRange({ unit: "custom", from: "2026-11-19" })).length, 0);
  assert.equal(filterReportTransactions([transaction], analysisRange({ unit: "custom" })).length, 1);
});

