import { z } from "zod";
import type { LedgerData } from "@/data";
import type { MetaRecords } from "../../domain/meta-records";
import { isMetaRecords } from "../../domain/meta-records";
import type { useIntl } from "../locale";
import { readWidgetScript, widgetScriptLimit } from "./widget-script";
import trend from "./widget-defaults/cashflow-trend.js?raw";
import expense from "./widget-defaults/expense-structure.js?raw";
import kinds from "./widget-defaults/transaction-kinds.js?raw";
import totals from "./widget-defaults/account-totals.js?raw";

export const widgetTitleLimit = 80;

const definitionSchema = z.object({
  title: z.string().trim().min(1, "Enter a widget title.").max(widgetTitleLimit),
  script: z.string().max(widgetScriptLimit).refine((script) => readWidgetScript(script) !== undefined),
});

export type WidgetDefinition = z.infer<typeof definitionSchema>;
export type LedgerWidget = Readonly<{ key: string } & WidgetDefinition>;

export function widgetValue({ key, ...widget }: LedgerWidget): WidgetDefinition {
  if (!key) throw new Error("A widget needs an identifier.");
  return definitionSchema.parse(widget);
}

type Translate = ReturnType<typeof useIntl>["t"];
type Message = Parameters<Translate>[0];

export const defaultWidgetScripts = {
  line: { key: "builtin:cashflow-trend", label: "widgetDefaultTrend", script: trend },
  pie: { key: "builtin:expense-pie", label: "widgetExpenseStructure", script: expense },
  bar: { key: "builtin:kind-bar", label: "widgetDefaultBar", script: kinds },
  accountTotals: { key: "builtin:account-totals", label: "widgetAccountTotals", script: totals },
} as const satisfies Record<string, { key: string; label: Message; script: string }>;

const defaultWidgets = Object.values(defaultWidgetScripts);

export function isBuiltInWidget(key: string) {
  return defaultWidgets.some((widget) => widget.key === key);
}

const priorDefaultHashes: Readonly<Record<string, readonly string[]>> = {
  [defaultWidgetScripts.line.key]: [
    "ca4e943671a58a10f90d4236ae03e6e529e5ac0522caa1b9610f1b4f46cd70d6",
    "b9b97b90e07848f7508954f8b4fc1c65a455b6b8b6a8d47f32f889d976c91660",
    "655936e2f2257c55d1b7b2e8fb32f7cb8f37fc76a447c07a601552ee17df04f9",
  ],
  [defaultWidgetScripts.pie.key]: [
    "c8bfa1350060713f54f56f01b2b49d8ea23e23de5443a1904bda6a1baf85dbbd",
    "60ef36cf5e4eb328b473500630144128a1e57e723c8084826918b1098040bbb5",
  ],
  [defaultWidgetScripts.bar.key]: [
    "636b2ce6d97f9809321fa39162f25a8cdb4b729bde2ee4352d87e3457f670e52",
    "b4c53226bf93170ce543b02592b065b5d83b19958b9d9e3400db26fd67518804",
  ],
  [defaultWidgetScripts.accountTotals.key]: [
    "df67748152705fe10e4568997f6e2d3ef4a43259c7880b113af69d164ad2502a",
    "a6545e4a7d0cd037ba48cccc37f3f98b73816d5e42b53d8aaafb04a5f5797b1c",
    "9d91656c8bb9ba9b2f2f71dd52408caf70e09c9c190fa2cc2e797f416bef8957",
  ],
};

export function restoreDefaultWidgets(repository: Pick<LedgerData, "insertMissingMeta">, t: Translate, onlyWhenEmpty = false) {
  const records = Object.fromEntries(defaultWidgets.map(({ key, label, script }) => [key, widgetValue({ key, title: t(label), script })]));
  return repository.insertMissingMeta("widget", records, onlyWhenEmpty ? { onlyWhenEmpty } : { replaceNull: true });
}

export async function initializeDefaultWidgets(repository: Pick<LedgerData, "insertMissingMeta">, t: Translate, records: MetaRecords) {
  if (!Object.keys(records).length) return restoreDefaultWidgets(repository, t, true);
  if (!crypto.subtle) return 0;
  const replacements: [string, MetaRecords][] = [];
  const previous: [string, MetaRecords][] = [];
  for (const { key, script } of defaultWidgets) {
    const installed = records[key];
    if (!isMetaRecords(installed) || typeof installed.script !== "string" || installed.script === script) continue;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(installed.script));
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (!priorDefaultHashes[key].includes(hash)) continue;
    replacements.push([key, { ...installed, script }]);
    previous.push([key, installed]);
  }
  return replacements.length
    ? repository.insertMissingMeta("widget", Object.fromEntries(replacements), { replaceUnchanged: Object.fromEntries(previous) })
    : 0;
}

export function readWidgets(records: MetaRecords): readonly LedgerWidget[] {
  return Object.entries(records).flatMap(([key, value]) => {
    const widget = definitionSchema.safeParse(value).data;
    return widget ? [{ key, ...widget }] : [];
  });
}

export async function saveWidget(repository: Pick<LedgerData, "updateMeta">, widget: LedgerWidget) {
  if (isBuiltInWidget(widget.key)) throw new Error("Copy this built-in widget before editing it.");
  return repository.updateMeta("widget", widget.key, (records) => {
    if (records[widget.key] === null) throw new Error("This widget has been deleted.");
    return widgetValue(widget);
  });
}

export function deleteWidget(repository: Pick<LedgerData, "updateMeta">, key: string) {
  return repository.updateMeta("widget", key, () => null);
}
