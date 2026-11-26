// ==UserScript==
// @version 1.2
// @grant read:transactions
// ==/UserScript==

const en = ctx.locale === "en";
ctx.views({
  simple: { label: en ? "Pie chart" : "饼图", icon: "chart-pie" },
  detail: { label: en ? "Expense details" : "支出明细", icon: "table-2" },
});
const number = new Intl.NumberFormat(ctx.locale);
function text({ units, scale }) {
  const base = 10n ** BigInt(scale);
  const fraction = String(units % base).padStart(scale, "0").replace(/0+$/, "");
  return number.format(units / base) + (fraction ? `.${fraction}` : "");
}
const groups = await ctx.report({ type: "categories", metric: "expense", positiveOnly: true });
if (!groups.length) {
  ctx.title(ctx.widgetTitle);
  ctx.render(en ? "<p>No expenses to chart.</p>" : "<p>没有可绘制的支出。</p>");
  return;
}
const currency = groups.length === 1 ? groups[0].currency : ctx.select({
  key: "currency", label: en ? "Currency" : "币种",
  options: groups.map(({ currency }) => ({ value: currency, label: currency })),
});
const subtext = groups.length === 1 ? currency?.slice(0, 100) : undefined;
const rows = groups.find((group) => group.currency === currency).rows;
const namesByKey = new Map(ctx.transactions.flatMap(({ postings }) => postings.map(({ accountKey, accountName }) => [accountKey, accountName])));
const names = rows.map(({ category }) => category ? namesByKey.get(category) ?? category : (en ? "Uncategorized" : "未分类"));
if (ctx.view === "detail") {
  if (groups.length === 1) ctx.render(`<small>${ctx.escape(currency)}</small>`);
  ctx.table({
    caption: ctx.widgetTitle,
    label: en ? "Account" : "账户", columns: [en ? "Expense" : "支出"],
    rows: rows.map(({ value }, index) => ({ label: names[index], values: [text(value)] })),
  });
  return;
}
ctx.chart({
  title: { text: ctx.widgetTitle, left: "center", subtext },
  tooltip: { trigger: "item" },
  legend: { type: "scroll", bottom: 0 },
  series: [{ type: "pie", radius: "58%", stillShowZeroSum: false, label: { show: false },
    data: rows.map(({ value: { units, scale } }, index) => {
      const value = Number(`${units}e-${scale}`);
      return { name: names[index], value: Number.isFinite(value) ? value : 0 };
    }) }],
}, { label: en ? "Pie chart" : "饼图", height: subtext ? 252 : 232 });
