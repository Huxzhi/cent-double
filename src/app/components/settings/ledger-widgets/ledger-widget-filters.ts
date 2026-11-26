import type { EntryAccount } from "@/domain/account";
import type { TagOption } from "@/app/store/tags";
import type { useIntl } from "@/app/locale";
import type { LedgerWidgetPeriod, LedgerWidgetPreference } from "@/app/store/ledger-widgets";
import { accountLabel } from "../../../accounts/account-labels";
import { calendarRange, recentDaysRange } from "../../../../reports/local-day";
import type { DateRange } from "../../../../reports/local-day";
import type { ReportFilters } from "../../../../reports/report-data";

export const ledgerWidgetPeriodLabels = {
  thisWeek: "analysisThisWeek",
  thisMonth: "widgetThisMonth",
  thisYear: "analysisThisYear",
  last30Days: "widgetLast30Days",
  last7Days: "widgetLast7Days",
  custom: "analysisCustom",
} as const;

export function ledgerWidgetRange(period: LedgerWidgetPeriod, today: string): DateRange {
  switch (period) {
    case "thisWeek": return calendarRange("week", 0, today);
    case "thisMonth": return calendarRange("month", 0, today);
    case "thisYear": return calendarRange("year", 0, today);
    case "last30Days": return recentDaysRange(today, 30);
    case "last7Days": return recentDaysRange(today, 7);
    default: return { from: period.from, to: period.to };
  }
}

export function ledgerWidgetFilters({ period, kind, accountKey, currency, tagKey }: LedgerWidgetPreference, today: string): ReportFilters {
  return { ...ledgerWidgetRange(period, today), kind, accountKey, currency, tagKey };
}

export function ledgerWidgetScope(
  { period, kind, accountKey, currency, tagKey }: LedgerWidgetPreference,
  { accounts, tags }: { accounts: readonly EntryAccount[]; tags: readonly TagOption[] },
  t: ReturnType<typeof useIntl>["t"],
) {
  const account = accounts.find(({ key }) => key === accountKey);
  const tag = tags.find(({ key }) => key === tagKey);
  const dateLabel = typeof period === "string" ? t(ledgerWidgetPeriodLabels[period])
    : `${period.from ?? t("analysisEarliest")} – ${period.to ?? t("analysisLatest")}`;
  return [dateLabel, kind && t(kind), accountKey && accountLabel(account ?? { key: accountKey }, t),
    currency, tagKey && (tag?.name ?? tagKey)].filter(Boolean).join(" · ");
}
