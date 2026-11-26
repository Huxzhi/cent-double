import { z } from "zod";
import type { LedgerData } from "@/data";
import { isMetaRecords } from "../../domain/meta-records";
import type { MetaRecords } from "../../domain/meta-records";
import type { useIntl } from "../locale";
import { transactionFiltersSchema } from "../../domain/transaction-filters";
import { customDateRangeSchema, reportBlockSchema } from "./report-fields";
import type { ReportBlock } from "./report-fields";
import { defaultWidgetScripts } from "./widget";
import type { LedgerWidget } from "./widget";

export const calendarUnits = ["week", "month", "year"] as const;
const calendarPeriod = z.object({
  unit: z.enum(calendarUnits),
  pick: z.union([z.number().int().min(0).max(2), z.iso.date()]),
}).refine(({ unit, pick }) => unit === "week" || pick !== 2, "This period has only two relative ranges.");

const analysisPeriodSchema = z.union([calendarPeriod, customDateRangeSchema]);
export type AnalysisPeriod = z.infer<typeof analysisPeriodSchema>;

const analysisWidgetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("block"), key: reportBlockSchema }),
  z.object({ type: z.literal("widget"), key: z.string().min(1) }),
]);
export type AnalysisWidget = z.infer<typeof analysisWidgetSchema>;

export function analysisWidgetId({ type, key }: AnalysisWidget) {
  return `${type}:${key}`;
}

const analysisOrderKey = "@order";
const analysisOrderSchema = z.array(z.string().min(1)).refine((keys) => new Set(keys).size === keys.length);

type Translate = ReturnType<typeof useIntl>["t"];
type Message = Parameters<Translate>[0];

export const defaultAnalysisPeriod: AnalysisPeriod = { unit: "month", pick: 0 };
export const defaultCustomAnalysisPeriod = { unit: "custom" } as const;

const defaultViews = {
  overview: {
    label: "analysisOverview",
    widgets: [
      { type: "widget", key: defaultWidgetScripts.line.key },
      { type: "widget", key: defaultWidgetScripts.pie.key },
      ...analysisWidgetReferences(["count", "byKind"]),
    ],
  },
  byKind: { label: "analysisBreakdown", widgets: analysisWidgetReferences(["byKind"]) },
  postingTotals: { label: "widgetPostingTotals", widgets: analysisWidgetReferences(["postingTotals"]) },
} satisfies Record<string, { label: Message; widgets: AnalysisWidget[] }>;

const analysisViewSchema = transactionFiltersSchema.extend({
  key: z.string().min(1, "An analysis view needs an identifier.")
    .refine((key) => key !== analysisOrderKey, "An analysis view needs an identifier."),
  title: z.string().trim().min(1, "Enter a view name.").max(80).optional(),
  period: analysisPeriodSchema.optional(),
  widgets: z.array(analysisWidgetSchema).refine((items) => new Set(items.map(analysisWidgetId)).size === items.length),
}).refine(({ key, title }) => !!title || Object.hasOwn(defaultViews, key), "Enter a view name.");

export type AnalysisView = Readonly<z.infer<typeof analysisViewSchema>>;

export function analysisWidgetReferences(blocks: readonly ReportBlock[], widgets: readonly LedgerWidget[] = []): AnalysisWidget[] {
  return [
    ...blocks.map((key) => ({ type: "block" as const, key })),
    ...widgets.map(({ key }) => ({ type: "widget" as const, key })),
  ];
}

export function readAnalysis(records: MetaRecords) {
  const views: readonly AnalysisView[] = Object.entries(records).flatMap(([key, value]) => {
    if (key === analysisOrderKey || !isMetaRecords(value)) return [];
    const view = analysisViewSchema.safeParse({ ...value, key }).data;
    return view ? [view] : [];
  });
  const order: readonly string[] = analysisOrderSchema.safeParse(records[analysisOrderKey]).data ?? [];
  return { views, order };
}

export function analysisViewChoices(analysis: ReturnType<typeof readAnalysis>, t: Translate) {
  const viewByKey = new Map(analysis.views.map((view) => [view.key, view]));
  const builtIns = Object.entries(defaultViews).map(([key, { label, widgets }]) => {
    const saved = viewByKey.get(key);
    return { key, label: saved?.title ?? t(label), config: saved ?? { key, widgets } };
  });
  const custom = analysis.views.flatMap((view) =>
    Object.hasOwn(defaultViews, view.key) || !view.title ? [] : [{ key: view.key, label: view.title, config: view }]);
  const available = new Map([...builtIns, ...custom].map((item) => [item.key, item]));
  return [...new Set([...analysis.order, ...available.keys()])].flatMap((key) => available.get(key) ?? []);
}

export function saveAnalysisView(repository: Pick<LedgerData, "updateMeta">, view: AnalysisView) {
  return repository.updateMeta("analysis", view.key, () => {
    const { key: _key, ...value } = analysisViewSchema.parse(view);
    return value;
  });
}

export function saveAnalysisOrder(repository: Pick<LedgerData, "updateMeta">, order: readonly string[]) {
  return repository.updateMeta("analysis", analysisOrderKey, () => analysisOrderSchema.parse(order));
}
