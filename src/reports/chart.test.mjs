import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../test/load-source.mjs";

const [{ trendChartData, categoryChartData }, { formatDecimal },
  { widgetValue, readWidgets, saveWidget, deleteWidget, defaultWidgetScripts, restoreDefaultWidgets },
  { summarizeAccountTotals }, { blockUsesPostings, filterReportTransactions, summarizeReport },
  { approvedWidgetGrants, readWidgetScript, widgetScriptSource },
  { fetchWidgetData }, { readWidgetReport }, { chartOptionSchema, widgetChartOutputSchema, widgetTableSchema, widgetTitleSchema,
    widgetViewsSchema }] = await loadSource(
  "/src/reports/chart-data.ts", "/src/reports/decimal-amount.ts", "/src/app/store/widget.ts",
  "/src/reports/account-totals.ts", "/src/reports/report-data.ts", "/src/app/store/widget-script.ts", "/src/app/widget/script-runtime.ts",
  "/src/reports/widget-report.ts", "/src/app/store/widget-output.ts",
);

const accounts = [
  { key: "wallet", type: "asset" },
  { key: "food", type: "expense" },
  { key: "salary", type: "income" },
];
const posting = (accountKey, side, amount, currency = "CNY") => ({ accountKey, side, amount, currency });
const row = (kind, time, ...postings) => ({ kind, time, postings });
const series = (group, key) => group.series.find((item) => item.key === key).values;
const format = (amount) => formatDecimal(amount, new Intl.NumberFormat("en"));

test("收支趋势按原日期和币种汇总，每笔交易只计算费用或收入分录，退款反向入账", () => {
  const expenses = row("expense", "2026-11-01T23:59:00-10:00",
    posting("food", "debit", "9007199254740993.11"), posting("wallet", "credit", "9007199254740993.11"),
    posting("food", "debit", "500", "JPY"), posting("wallet", "credit", "500", "JPY"));
  const refund = row("refund", "2026-11-01T17:05:00+08:00", posting("wallet", "debit", "0.10"), posting("food", "credit", "0.10"));
  const income = row("income", "2026-11-04T08:00:00+08:00", posting("wallet", "debit", "20.40"), posting("salary", "credit", "20.40"));
  const [cny, jpy] = trendChartData({ metric: "cashflow", interval: "day" }, [income, refund, expenses], accounts);
  assert.deepEqual(cny.buckets, ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"]);
  assert.deepEqual([cny.currency, jpy.currency], ["CNY", "JPY"]);
  assert.deepEqual(series(cny, "expense").map(format), ["9,007,199,254,740,993.01", "0", "0", "0"]);
  assert.deepEqual(series(cny, "net").map(format), ["−9,007,199,254,740,993.01", "0", "0", "20.4"]);
  assert.equal(format(series(jpy, "expense")[0]), "500");
});

test("收支趋势使用通用视图切换，从同一数据源生成日历和折线", async () => {
  const transactions = [
    row("expense", "2026-01-01T23:50:00-10:00", posting("food", "debit", "30.10")),
    row("refund", "2026-01-03T14:30:00+08:00", posting("food", "credit", "5.10")),
    row("income", "2026-01-04T08:00:00+08:00", posting("salary", "credit", "42")),
    row("expense", "2026-04-15T18:00:00+08:00", posting("food", "debit", "100", "JPY")),
  ];
  const run = new (Object.getPrototypeOf(async function () {}).constructor)("ctx", defaultWidgetScripts.line.script);
  const options = { month: "2026-01", currency: "CNY", metric: "expense" };
  async function output(view) {
    const result = {};
    await run({
      view, locale: "en", widgetTitle: "Cashflow", escape: String, render() {},
      report: (query) => readWidgetReport(query, transactions, accounts),
      select: ({ key }) => options[key],
      views: () => assert.fail("The cashflow script uses the standard view toggle."),
      chart: (option, layout) => { result.chart = widgetChartOutputSchema.parse({ option, ...layout }); },
      table: () => assert.fail("The cashflow script displays charts without a table."),
    });
    return result;
  }
  const calendar = await output("simple");
  assert.equal(calendar.chart.option.title.text, "Cashflow");
  assert.equal(calendar.chart.option.calendar.range, "2026-01");
  assert.deepEqual(calendar.chart.option.series[0].data.slice(0, 4).map(({ value }) => value[1]), [30.1, 0, -5.1, 0]);
  const detailed = await output("detail");
  assert.equal(detailed.chart.option.title.text, "Cashflow");
  assert.equal(detailed.chart.option.series[0].type, "line");
  assert.deepEqual(detailed.chart.option.series.map(({ data }) => data[0][1]), [42, 25, 17]);
});

test("构成图使用过滤后的分录，饼图展示正净额，柱状图可展示负净额", () => {
  const rows = [
    row("expense", "2026-11-01", posting("wallet", "credit", "25.50")),
    row("refund", "2026-11-02", posting("food", "credit", "10")),
  ];
  const [pie] = categoryChartData({ metric: "expense", positiveOnly: true }, rows, accounts);
  assert.deepEqual(pie.rows.map(({ category, value }) => [category, format(value)]), [[null, "25.5"]]);
  const [bar] = categoryChartData({ metric: "expense" }, rows, accounts);
  assert.deepEqual(bar.rows.map(({ category, value }) => [category, format(value)]), [[null, "25.5"], ["food", "−10"]]);
  const [counts] = categoryChartData({ metric: "count" }, rows, accounts);
  assert.equal(counts.currency, undefined);
  assert.deepEqual(counts.rows.map(({ value }) => format(value)), ["1", "1"]);
});

test("自动粒度在较长区间按月，小组件只读取脚本定义", () => {
  const rows = [row("expense", "2024-01-31"), row("income", "2024-05-01")];
  const [data] = trendChartData({ metric: "count", interval: "auto" }, rows, accounts);
  assert.deepEqual(data.buckets, ["2024-01", "2024-02", "2024-03", "2024-04", "2024-05"]);
  assert.deepEqual(series(data, "count").map(format), ["1", "0", "0", "0", "1"]);
  const card = { key: "card", title: "总览", blocks: ["count"] };
  const widget = { key: "chart", title: "本期", script: widgetScriptSource("ctx.render('本期');", []) };
  assert.deepEqual(readWidgets({ card, chart: widgetValue(widget), future: [1] }), [widget]);
  assert.throws(() => widgetValue(card));
});

test("脚本查询可选择汇总序列和类别排序，返回原始精确金额", () => {
  const rows = [
    row("expense", "2026-11-01", posting("food", "debit", "12.00")),
    row("expense", "2026-11-02", posting("food", "debit", "5.00")),
    row("income", "2026-11-01", posting("salary", "credit", "20.00")),
  ];
  const line = { type: "trend", metric: "cashflow", interval: "day", series: ["expense"] };
  const bar = { type: "categories", metric: "count", order: "asc" };
  const [trend] = readWidgetReport(line, rows, accounts);
  assert.deepEqual(trend.series.map(({ key }) => key), ["expense"]);
  assert.deepEqual(trend.series[0].values[0], { units: 1200n, scale: 2 });
  assert.deepEqual(readWidgetReport(bar, rows, accounts)[0].rows.map(({ category }) => category), ["income", "expense"]);
  assert.throws(() => readWidgetReport({ ...line, series: [] }, rows, accounts));
});

test("脚本默认可读，只申请写入和联网", () => {
  const widget = { key: "script", title: "本期", script: widgetScriptSource("ctx.render('<p>test</p>');", ["read:transactions", "read:accounts"]) };
  assert.deepEqual(readWidgetScript(widget.script), { version: "1.0", grants: [], origins: [] });
  assert.deepEqual(readWidgets({ script: widgetValue(widget) }), [widget]);
  const body = "ctx.render('hello');";
  const source = widgetScriptSource(body, ["read:tags", "write:transactions", "network"])
    .replace("// ==/UserScript==", "// @connect https://example.test:443/\n// ==/UserScript==");
  assert.deepEqual(readWidgetScript(source), { version: "1.0", grants: ["write:transactions", "network"], origins: ["https://example.test"] });
  const readOnly = widgetScriptSource(body, []);
  assert.deepEqual(readWidgetScript(readOnly)?.grants, []);
  assert.deepEqual(readWidgetScript(readOnly.replace("// @grant none\n", ""))?.grants, []);
  for (const script of [body, "// @permissions network", "// @permissions accounts, accounts",
    source.replace("1.0", "beta"), source.replace("// @grant network\n", ""),
    source.replace("https://example.test:443/", "*"), widgetScriptSource(body, ["network"])]) {
    assert.equal(readWidgetScript(script), undefined);
    assert.throws(() => widgetValue({ ...widget, script }));
  }
});

test("小组件高权限按当前源码和勾选项校验，旧版整份授权需要重审", () => {
  const script = widgetScriptSource("ctx.render('hello');", ["write:transactions", "network"])
    .replace("// ==/UserScript==", "// @connect https://example.test\n// ==/UserScript==");
  const { grants } = readWidgetScript(script);
  const approval = { script, grants: ["network"] };
  assert.deepEqual(approvedWidgetGrants(undefined, script, grants), []);
  assert.deepEqual(approvedWidgetGrants(script, script, grants), []);
  assert.deepEqual(approvedWidgetGrants(approval, script, grants), ["network"]);
  assert.deepEqual(approvedWidgetGrants(approval, script + "\n", grants), []);
  assert.deepEqual(approvedWidgetGrants(approval, script, ["write:transactions"]), []);
});

test("默认小组件是可同步的只读脚本", async () => {
  const calls = [];
  const repo = { insertMissingMeta: async (...args) => (calls.push(args), Object.keys(args[1]).length) };
  assert.equal(await restoreDefaultWidgets(repo, (label) => label, true), 4);
  const [[group, records, options]] = calls;
  assert.equal(group, "widget");
  assert.deepEqual(options, { onlyWhenEmpty: true });
  assert.deepEqual(Object.keys(records), Object.values(defaultWidgetScripts).map(({ key }) => key));
  for (const { key, script } of readWidgets(records)) {
    const version = key === defaultWidgetScripts.line.key || key === defaultWidgetScripts.accountTotals.key ? "1.3" : "1.2";
    assert.deepEqual(readWidgetScript(script), { version, grants: [], origins: [] });
  }
  await restoreDefaultWidgets(repo, (label) => label);
  assert.deepEqual(calls[1][2], { replaceNull: true });
});

test("自带小组件拒绝覆盖，副本使用独立 ID 保存", async () => {
  const { key, script } = defaultWidgetScripts.line;
  const original = { title: "总体收支趋势", script };
  const records = { [key]: original };
  const repo = {
    async updateMeta(type, key, edit) {
      assert.equal(type, "widget");
      records[key] = edit(records);
    },
  };

  const copy = { key: "01a1eceb-3540-7a01-8b22-9a0011223301", title: "总体收支趋势 副本", script: script + "\n// customized" };
  await assert.rejects(saveWidget(repo, { ...copy, key }), /Copy this built-in widget/);
  await saveWidget(repo, copy);
  assert.deepEqual(records[key], original);
  assert.deepEqual(records[copy.key], widgetValue(copy));
});

test("自带图表脚本分别提供简约和详细内容", async () => {
  const transactions = [
    row("expense", "2026-11-01", { ...posting("food", "debit", "12.00"), accountName: "餐饮" }),
    row("income", "2026-11-02", { ...posting("salary", "credit", "30.00"), accountName: "工资" }),
  ];
  const { line, pie, bar } = defaultWidgetScripts;
  for (const { key, script } of [line, pie, bar]) {
    const run = new (Object.getPrototypeOf(async function () {}).constructor)("ctx", script);
    for (const view of ["simple", "detail"]) {
      const output = {};
      await run({
        view, locale: "zh-CN", widgetTitle: "测试小组件", transactions, escape: String,
        report: (query) => readWidgetReport(query, transactions, accounts),
        select: ({ initial, options }) => initial ?? options[0].value,
        views: (views) => { output.views = widgetViewsSchema.parse(views); },
        chart: (option, layout) => { output.chart = widgetChartOutputSchema.parse({ option, ...layout }); },
        table: (table) => { output.table = widgetTableSchema.parse(table); },
        title: (title) => { output.title = widgetTitleSchema.parse(title); },
        render: (html) => { output.html = html; },
      });
      if (key !== defaultWidgetScripts.line.key) assert(output.views[view].label);
      if (output.chart) {
        assert.deepEqual(output.chart.option.title, {
          text: "测试小组件",
          left: "center",
          ...(key === defaultWidgetScripts.bar.key ? {} : { subtext: "CNY" }),
        });
        assert.equal(output.title, undefined);
      }
      if (view === "simple") assert(output.chart || output.html?.includes("<dl>"));
      else assert(output.chart || output.table?.rows.length);
    }
  }
});

test("删除小组件写入 null，占用原 ID 并阻止旧编辑会话复活", async () => {
  const widget = { key: "sample", title: "小组件", script: widgetScriptSource("ctx.render('hello');", []) };
  const records = { [widget.key]: widgetValue(widget) };
  const repo = {
    async updateMeta(type, key, edit) {
      assert.equal(type, "widget");
      records[key] = edit(records);
    },
  };
  await deleteWidget(repo, widget.key);
  assert.deepEqual(records, { [widget.key]: null });
  assert.deepEqual(readWidgets(records), []);
  await assert.rejects(saveWidget(repo, widget), /widget has been deleted/);
});

test("小组件联网只访问授权来源，忽略浏览器身份并拒绝跳转", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async () => new Response("hello"));
  const signal = new AbortController().signal;
  const allowed = ["https://example.test", "https://ledger.test"];
  for (const url of ["https://other.test/echo", "https://ledger.test/data", "https://a:b@example.test/echo", "blob:https://example.test/data"]) {
    await assert.rejects(fetchWidgetData({ url }, allowed, "https://ledger.test", signal), /outside the approved/);
  }
  assert.equal(fetch.mock.callCount(), 0);
  const result = await fetchWidgetData({ url: "https://example.test/echo", options: { method: "POST", body: "input" } }, allowed, "https://ledger.test", signal);
  assert.deepEqual(result, { status: 200, ok: true, body: "hello" });
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url.href, "https://example.test/echo");
  assert.deepEqual(options, { method: "POST", body: "input", mode: "cors", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal });
});

test("小组件接受 ECharts 图表数据与布局字段，并拒绝 HTML 和可加载资源的字段", () => {
  const option = {
    title: { text: "收支对比" },
    tooltip: { trigger: "axis" },
    xAxis: { type: "category", data: ["一月", "二月"] },
    yAxis: { type: "value" },
    series: [{ type: "bar", name: "支出", data: [10, null] }, { type: "line", smooth: true, data: [30, 40] }],
  };
  assert.deepEqual(chartOptionSchema.parse(option), option);
  const pie = { series: [{ type: "pie", radius: ["35%", "65%"], data: [{ name: "餐饮", value: 40 }] }] };
  assert.deepEqual(chartOptionSchema.parse(pie), pie);
  assert.equal(widgetTitleSchema.parse(null), null);
  for (const invalid of [
    { ...option, title: { ...option.title, link: "https://example.test" } },
    { ...option, tooltip: { formatter: "<img>" } },
    { ...option, series: [{ type: "line", symbol: "image://https://example.test/icon.png", data: [12] }] },
    { ...option, series: [{ type: "scatter", data: [12] }] },
    { type: "bar", data: [{ label: "旧格式", value: 12 }] },
  ]) assert.equal(chartOptionSchema.safeParse(invalid).success, false);
});

test("收支合计按账户类型与币种汇总筛选后的分录，反向分录冲减净额", () => {
  const transactions = [
    row("expense", "2026-11-01", posting("food", "debit", "35.10"), posting("wallet", "credit", "35.10"),
      posting("unknown", "debit", "6", "JPY"), posting("wallet", "credit", "6", "JPY")),
    row("refund", "2026-11-02", posting("food", "credit", "5.01"), posting("wallet", "debit", "5.01")),
    row("other", "2026-11-03", posting("salary", "credit", "10", "USD"), posting("wallet", "debit", "10", "USD")),
    row("refund", "2026-11-04", posting("salary", "debit", "0.1", "USD"), posting("wallet", "credit", "0.1", "USD")),
    row("expense", "2026-12-01", posting("food", "debit", "100"), posting("wallet", "credit", "100")),
  ];
  const filtered = filterReportTransactions(transactions, { to: "2026-11-30" });
  const { postings } = summarizeReport(filtered, blockUsesPostings("accountTotals"));
  const totals = summarizeAccountTotals(postings, accounts);
  assert.deepEqual(totals.map(({ currency, expense, income }) => [currency, format(expense), format(income)]),
    [["CNY", "30.09", "0"], ["USD", "0", "9.9"]]);
  const wallet = filterReportTransactions(transactions, { accountKey: "wallet" });
  assert.deepEqual(summarizeAccountTotals(wallet.flatMap(({ postings }) => postings), accounts), []);
});
