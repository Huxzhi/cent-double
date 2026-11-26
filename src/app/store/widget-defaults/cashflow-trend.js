// ==UserScript==
// @version 1.3
// @grant read:transactions
// ==/UserScript==

const en = ctx.locale === "en";
function plot({ units, scale }) {
  const value = Number(`${units}e-${scale}`);
  return Number.isFinite(value) ? value : null;
}
const labels = en
  ? { line: "Line chart", calendar: "Calendar", currency: "Currency", month: "Calendar month",
      metric: "Calendar metric", income: "Income", expense: "Expense", net: "Net", empty: "No matching transactions" }
  : { line: "折线图", calendar: "日历", currency: "币种", month: "日历月份",
      metric: "日历指标", income: "收入", expense: "支出", net: "结余", empty: "没有符合条件的交易" };
const trend = await ctx.report({ type: "trend", metric: "cashflow", interval: ctx.view === "detail" ? "auto" : "day" });
if (!trend.length) {
  ctx.title(ctx.widgetTitle);
  ctx.render(`<p>${labels.empty}</p>`);
  return;
}

const currency = trend.length > 1 ? ctx.select({
  key: "currency", label: labels.currency,
  options: trend.map(({ currency }) => ({ value: currency, label: currency })),
}) : trend[0].currency;
const subtext = trend.length === 1 ? currency?.slice(0, 100) : undefined;
const title = { text: ctx.widgetTitle, left: "center", subtext };
const group = trend.find((item) => item.currency === currency);

if (ctx.view === "detail") {
  const days = group.buckets[0].length === 10;
  const times = group.buckets.map((date) => Date.parse(days ? date : `${date}-01`));
  const lineStyles = { income: "dashed", expense: "solid", net: "dotted" };
  ctx.chart({
    title,
    useUTC: true,
    legend: { show: true, type: "scroll" },
    tooltip: { trigger: "axis" },
    xAxis: { type: "time", axisLabel: { formatter: days ? "{MM}-{dd}" : "{yyyy}-{MM}" } },
    yAxis: { type: "value" },
    series: group.series.map(({ key, values }) => ({
      type: "line", name: labels[key], showSymbol: times.length <= 40, lineStyle: { type: lineStyles[key] },
      data: values.map((amount, index) => [times[index], plot(amount)]),
    })),
  }, { label: labels.line, height: subtext ? 252 : 232 });
  return;
}

const months = [...new Set(group.buckets.map((day) => day.slice(0, 7)))].reverse();
const monthFormat = new Intl.DateTimeFormat(ctx.locale, { month: "long", year: "numeric", timeZone: "UTC" });
const monthName = (month) => monthFormat.format(new Date(`${month}-01T00:00:00Z`));
const month = ctx.select({ key: "month", label: labels.month, options: months.map((value) => ({ value, label: monthName(value) })) });
const metric = ctx.select({
  key: "metric", label: labels.metric, initial: "expense",
  options: group.series.map(({ key }) => ({ value: key, label: labels[key] })),
});
const values = group.series.find(({ key }) => key === metric).values;
const indexes = new Map(group.buckets.map((date, index) => [date, index]));
const first = new Date(`${month}-01T00:00:00Z`);
const last = new Date(first);
last.setUTCMonth(first.getUTCMonth() + 1, 0);
const days = last.getUTCDate();
const weekday = new Intl.DateTimeFormat(ctx.locale, { weekday: "short", timeZone: "UTC" });
const points = Array.from({ length: days }, (_, index) => {
  const day = index + 1;
  const date = `${month}-${String(day).padStart(2, "0")}`;
  const amount = values[indexes.get(date)];
  return { value: [date, amount ? plot(amount) ?? 0 : 0], label: { formatter: String(day) } };
});
const amounts = points.map(({ value }) => value[1]);
const lowest = Math.min(0, ...amounts);
const highest = Math.max(0, ...amounts);
const showScale = lowest !== 0 || highest !== 0;
const bound = Math.max(-lowest, highest) || 1;
const signed = metric === "net" || lowest < 0;
const min = signed ? -bound : 0;
const scale = new Intl.NumberFormat(ctx.locale, { notation: "compact", maximumFractionDigits: 1 });
const weeks = Math.ceil(((first.getUTCDay() + 6) % 7 + days) / 7);
const titleSpace = subtext ? 50 : 32;

ctx.chart({
  title,
  calendar: {
    range: month, orient: "vertical", cellSize: ["auto", 31], left: 1, right: 1, top: 26 + titleSpace,
    dayLabel: { firstDay: 1, nameMap: Array.from({ length: 7 }, (_, day) => weekday.format(new Date(Date.UTC(2024, 0, day + 7)))), margin: 8 },
    monthLabel: { show: false }, yearLabel: { show: false }, splitLine: { show: false },
  },
  visualMap: {
    type: "continuous", show: showScale, min, max: bound, dimension: 1, orient: "horizontal",
    left: "center", bottom: 0, itemWidth: 8, itemHeight: 86,
    text: [scale.format(bound), scale.format(min)],
    inRange: { color: signed ? ["#df8273", "#eaf1ed", "#479f8d"] : ["#eaf1ed", metric === "expense" ? "#dd876f" : "#479f8d"] },
  },
  tooltip: { trigger: "item" },
  series: [{ type: "heatmap", coordinateSystem: "calendar", data: points, label: { show: true, color: "#152f24", fontSize: 11 },
    itemStyle: { borderWidth: 1.5, borderColor: "#ffffff" } }],
}, { label: `${labels.calendar} · ${monthName(month)}`, height: titleSpace + (showScale ? 54 : 32) + weeks * 31 });
