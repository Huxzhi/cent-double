// ==UserScript==
// @version 1.2
// @grant read:transactions
// ==/UserScript==

const en = ctx.locale === "en";
ctx.views({
  simple: { label: en ? "Bar chart" : "柱状图", icon: "chart-column" },
  detail: { label: en ? "Transaction type details" : "交易类型明细", icon: "table-2" },
});
const labels = en
  ? { expense: "Expense", income: "Income", transfer: "Transfer", refund: "Refund", depreciation: "Depreciation", other: "Other" }
  : { expense: "支出", income: "收入", transfer: "转账", refund: "退款", depreciation: "折旧", other: "其他" };
const [group] = await ctx.report({ type: "categories", metric: "count" });
if (!group) {
  ctx.title(ctx.widgetTitle);
  ctx.render(en ? "<p>No matching transactions.</p>" : "<p>没有符合条件的交易。</p>");
  return;
}
const names = group.rows.map(({ category }) => labels[category] ?? category);
if (ctx.view === "detail") {
  const number = new Intl.NumberFormat(ctx.locale);
  ctx.table({
    caption: ctx.widgetTitle,
    label: en ? "Transaction type" : "交易类型", columns: [en ? "Count" : "笔数"],
    rows: group.rows.map(({ value }, index) => ({ label: names[index], values: [number.format(value.units)] })),
  });
  return;
}
ctx.chart({
  title: { text: ctx.widgetTitle, left: "center" },
  tooltip: { trigger: "item" },
  xAxis: { type: "value" },
  yAxis: { type: "category", data: names, inverse: true },
  series: [{ type: "bar", barMaxWidth: 22, data: group.rows.map(({ value }) => Number(value.units)) }],
}, { label: en ? "Bar chart" : "柱状图", height: Math.max(152, group.rows.length * 24 + 58) });
