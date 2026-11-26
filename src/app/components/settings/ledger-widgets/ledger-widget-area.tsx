import { useCallback, useMemo } from "react";
import { useBookMeta, useLedgerQuery } from "@/app/store/ledger";
import type { LedgerData } from "@/data";
import type { LedgerWidget } from "@/app/store/widget";
import { useIntl } from "@/app/locale";
import { widgetsForBook } from "@/app/store/ledger-widgets";
import type { LedgerWidgetPreference } from "@/app/store/ledger-widgets";
import { usePreference } from "@/app/store/preference";
import { localDay } from "@/reports/local-day";
import { filterReportTransactions } from "@/reports/report-data";
import { WidgetCard } from "@/app/widget/widget-card";
import { ledgerWidgetFilters, ledgerWidgetScope } from "./ledger-widget-filters";

function LedgerWidgetCard({ widget, placement }: {
  widget: LedgerWidget;
  placement: LedgerWidgetPreference;
}) {
  const { t } = useIntl();
  const accounts = useBookMeta("accounts");
  const tags = useBookMeta("tags");
  const today = localDay(new Date());
  const filters = useMemo(() => ledgerWidgetFilters(placement, today), [placement, today]);
  const load = useCallback((app: Pick<LedgerData, "readReportTransactions">) => app.readReportTransactions(filters), [filters]);
  const { data, error } = useLedgerQuery(load);
  const transactions = useMemo(() => data ? filterReportTransactions(data, filters) : [], [data, filters]);
  if (!data) return <p className="caption" role={error ? "alert" : "status"}>{error ?? t("loadingTransactions")}</p>;
  return <WidgetCard widget={widget} transactions={transactions} accounts={accounts}
    scope={ledgerWidgetScope(placement, { accounts, tags }, t)} />;
}

export function LedgerWidgetArea({ book }: { book: string }) {
  const { t } = useIntl();
  const preferences = usePreference((state) => widgetsForBook(state.ledgerWidgets, book));
  const widgets = useBookMeta("widget");
  const definitions = new Map(widgets.map((widget) => [widget.key, widget]));
  const active = preferences.flatMap((placement) => {
    const widget = definitions.get(placement.widgetKey);
    return placement.enabled && widget ? [{ placement, widget }] : [];
  });
  if (!active.length) return null;

  return (
    <section aria-label={t("ledgerWidgets")} className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-start gap-3">
      {active.map(({ placement, widget }) => <LedgerWidgetCard key={placement.id} placement={placement} widget={widget} />)}
    </section>
  );
}
