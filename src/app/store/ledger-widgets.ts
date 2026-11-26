import { z } from "zod";
import { transactionFiltersSchema } from "../../domain/transaction-filters";
import { customDateRangeSchema } from "./report-fields";

const presetPeriods = ["thisWeek", "thisMonth", "thisYear", "last30Days", "last7Days"] as const;
export const ledgerWidgetPeriods = [...presetPeriods, "custom"] as const;

const period = z.union([z.enum(presetPeriods), customDateRangeSchema]);
export const ledgerWidgetPreference = z.object({
  id: z.string().min(1),
  widgetKey: z.string().min(1),
  enabled: z.boolean(),
  period,
  ...transactionFiltersSchema.shape,
});

export type LedgerWidgetPeriod = z.infer<typeof period>;
export type LedgerWidgetPreference = z.infer<typeof ledgerWidgetPreference>;
export type LedgerWidgetPreferences = Record<string, readonly LedgerWidgetPreference[]>;

const empty: readonly LedgerWidgetPreference[] = [];

export function widgetsForBook(preferences: LedgerWidgetPreferences, book: string) {
  return Object.hasOwn(preferences, book) ? preferences[book] : empty;
}
