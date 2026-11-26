import { z } from "zod";

// Script options are data. HTML tooltips, URLs, functions and executable extensions stay outside this interface.
const label = z.string().max(100);
const color = z.string().regex(/^#[\da-f]{3}(?:[\da-f]{3})?$/i);
const inset = z.number().min(0).max(300);
const radius = z.union([z.number().min(0).max(400), z.string().regex(/^(?:\d{1,2}(?:\.\d+)?|100)%$/)]);
const chartLabel = z.strictObject({
  show: z.boolean().optional(), formatter: label.optional(), color: color.optional(), fontSize: z.number().min(8).max(24).optional(),
});
const axis = z.strictObject({
  type: z.enum(["category", "time", "value"]).optional(), name: label.optional(),
  data: z.array(label).max(5000).optional(), inverse: z.boolean().optional(),
  min: z.number().optional(), max: z.number().optional(), axisLabel: chartLabel.optional(),
});
const value = z.number().nullable();
const cartesian = {
  name: label.optional(),
  data: z.array(z.union([value, z.tuple([z.number(), value])])).max(5000),
};
const chartSeries = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("line"), ...cartesian, smooth: z.boolean().optional(), showSymbol: z.boolean().optional(),
    lineStyle: z.strictObject({ type: z.enum(["solid", "dashed", "dotted"]) }).optional() }),
  z.strictObject({ type: z.literal("bar"), ...cartesian, stack: label.optional(), barMaxWidth: inset.optional() }),
  z.strictObject({
    type: z.literal("pie"), name: label.optional(),
    data: z.array(z.strictObject({ name: label, value: z.number().min(0) })).max(5000),
    stillShowZeroSum: z.boolean().optional(), label: chartLabel.optional(),
    radius: z.union([radius, z.tuple([radius, radius])]).optional(),
  }),
  z.strictObject({
    type: z.literal("heatmap"), coordinateSystem: z.literal("calendar"),
    data: z.array(z.strictObject({ value: z.tuple([z.iso.date(), z.number()]), label: chartLabel.optional() })).max(366),
    label: chartLabel.optional(),
    itemStyle: z.strictObject({ borderWidth: z.number().min(0).max(5), borderColor: color }).optional(),
  }),
]);

const calendar = z.strictObject({
  range: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  orient: z.enum(["horizontal", "vertical"]).optional(),
  cellSize: z.tuple([z.union([inset, z.literal("auto")]), inset]).optional(),
  left: inset.optional(), right: inset.optional(), top: inset.optional(),
  dayLabel: z.strictObject({
    firstDay: z.number().int().min(0).max(6), nameMap: z.array(label).length(7), margin: inset.optional(),
  }).optional(),
  monthLabel: chartLabel.optional(), yearLabel: chartLabel.optional(),
  splitLine: z.strictObject({ show: z.boolean() }).optional(),
});
const visualMap = z.strictObject({
  type: z.literal("continuous"), show: z.boolean().optional(), min: z.number(), max: z.number(),
  dimension: z.literal(1).optional(), orient: z.literal("horizontal").optional(),
  left: z.literal("center").optional(), bottom: inset.optional(), itemWidth: inset.optional(), itemHeight: inset.optional(),
  text: z.tuple([label, label]).optional(),
  inRange: z.strictObject({ color: z.array(color).min(2).max(8) }),
});

export const chartOptionSchema = z.strictObject({
  title: z.strictObject({ text: label, subtext: label.optional(), left: z.literal("center").optional() }).optional(),
  tooltip: z.strictObject({ show: z.boolean().optional(), trigger: z.enum(["axis", "item"]).optional() }).optional(),
  legend: z.strictObject({ show: z.boolean().optional(), type: z.literal("scroll").optional(),
    top: inset.optional(), bottom: inset.optional() }).optional(),
  color: z.array(color).min(1).max(12).optional(),
  grid: z.strictObject({ left: inset.optional(), right: inset.optional(), top: inset.optional(), bottom: inset.optional() }).optional(),
  xAxis: axis.optional(), yAxis: axis.optional(), useUTC: z.boolean().optional(),
  calendar: calendar.optional(), visualMap: visualMap.optional(),
  series: z.array(chartSeries).min(1).max(8),
}).refine(({ series, calendar }) => !series.some(({ type }) => type === "heatmap") || !!calendar)
  .refine(({ series, xAxis, yAxis }) => !series.some(({ type }) => type === "line" || type === "bar") || !!(xAxis && yAxis));

export const widgetChartOutputSchema = z.strictObject({
  option: chartOptionSchema,
  label: label.optional(),
  height: z.number().int().min(100).max(600).optional(),
});
export type WidgetChartOutput = z.infer<typeof widgetChartOutputSchema>;
export type WidgetView = "simple" | "detail";
export const widgetTitleSchema = label.nullable();
const widgetViewButton = z.strictObject({
  icon: z.enum(["layout-grid", "table-2", "calendar-days", "chart-line", "chart-pie", "chart-column"]),
  label: z.string().trim().min(1).max(100),
});
export const widgetViewsSchema = z.strictObject({ simple: widgetViewButton, detail: widgetViewButton });
export type WidgetViews = z.infer<typeof widgetViewsSchema>;

export const widgetTableSchema = z.strictObject({
  caption: label.optional(),
  label,
  columns: z.array(label).min(1).max(8),
  rows: z.array(z.strictObject({ label, values: z.array(z.string().max(700)).max(8) })).max(5000),
}).refine(({ columns, rows }) => rows.every(({ values }) => values.length === columns.length));
export type ChartTable = z.infer<typeof widgetTableSchema>;

const controlKey = z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/i);
export const widgetControlsSchema = z.array(z.strictObject({
  key: controlKey,
  label,
  display: z.enum(["select", "buttons"]),
  value: label,
  options: z.array(z.strictObject({ value: label, label })).min(1).max(1000),
})).max(8).refine((controls) => new Set(controls.map(({ key }) => key)).size === controls.length &&
  controls.every(({ display, value, options }) => (display !== "buttons" || options.length <= 8) &&
    options.some((option) => option.value === value) && new Set(options.map((option) => option.value)).size === options.length));
export type WidgetControl = z.infer<typeof widgetControlsSchema>[number];
