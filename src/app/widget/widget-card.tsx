import { lazy, Suspense } from "react";
import type { EntryAccount } from "@/domain/account";
import type { FilteredReportTransaction } from "@/reports/report-data";
import type { LedgerWidget } from "@/app/store/widget";
import type { ChartTable, WidgetChartOutput } from "@/app/store/widget-output";
import { WidgetDataTable } from "./widget-output";

const ScriptWidget = lazy(async () => ({ default: (await import("./script-widget")).ScriptWidget }));
const EChartsChart = lazy(async () => ({ default: (await import("./echarts-chart")).EChartsChart }));

export interface WidgetScope {
  transactions: readonly FilteredReportTransaction[];
  accounts: readonly EntryAccount[];
}

interface Props extends WidgetScope {
  widget: LedgerWidget;
  scope?: string;
}

export function WidgetCard({ widget, scope, transactions, accounts }: Props) {
  return (
    <article aria-label={widget.title} className="panel grid min-w-0 gap-3 p-4">
      <Suspense fallback={<div aria-hidden="true" className="h-28 rounded-lg bg-inset" />}>
        <ScriptWidget
          widgetKey={widget.key}
          title={widget.title}
          script={widget.script}
          scopeLabel={scope}
          transactions={transactions}
          accounts={accounts}
          renderOutput={renderWidgetOutput}
        />
      </Suspense>
    </article>
  );
}

function renderWidgetOutput({ chart, table }: {
  chart?: WidgetChartOutput;
  table?: ChartTable;
}, titleInset?: number) {
  return (
    <>
      {chart && (
        <Suspense fallback={<div aria-hidden="true" className="h-28 rounded-lg bg-inset" />}>
          <EChartsChart chart={chart} titleInset={titleInset} />
        </Suspense>
      )}
      {table && <WidgetDataTable table={table} />}
    </>
  );
}
