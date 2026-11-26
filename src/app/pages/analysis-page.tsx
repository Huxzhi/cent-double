import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ListOrdered, Pencil, Plus } from "lucide-react";
import { v7 } from "uuid";
import type { LedgerData } from "@/data";
import { useIntl } from "@/app/locale";
import { analysisViewChoices, analysisWidgetId, defaultAnalysisPeriod, defaultCustomAnalysisPeriod } from "@/app/store/analysis";
import type { AnalysisPeriod, AnalysisView } from "@/app/store/analysis";
import { useBookMeta, useLedgerQuery } from "@/app/store/ledger";
import { accountLabel } from "../accounts/account-labels";
import { ReportBlockContent, reportBlockLabels } from "../report/report-block";
import { blockUsesPostings, filterReportTransactions, summarizeReport } from "../../reports/report-data";
import type { ReportFilters } from "../../reports/report-data";
import { WidgetCard } from "../widget/widget-card";
import { AnalysisPeriodPicker } from "../analysis/analysis-period-picker";
import { analysisRange } from "../../reports/analysis-periods";
import { AnalysisViewEditorDialog } from "../analysis/analysis-view-editor";
import { AnalysisViewSortDialog } from "../analysis/analysis-view-sort";

import { dialogs } from "../store/dialogs";

const viewButton = "button min-h-8 max-w-36 whitespace-nowrap px-2.5 py-0.5 text-xs font-medium aria-pressed:border-accent aria-pressed:bg-selection aria-pressed:text-accent";
const iconButton = "button size-9 min-h-0 p-0";

interface Props {
  enabled: boolean;
  ready: boolean;
  busy: boolean;
}

const loadDates = (app: Pick<LedgerData, "readTransactionDates">) => app.readTransactionDates();

export function AnalysisPage({ enabled, ready, busy }: Props) {
  const { locale, t } = useIntl();
  const analysis = useBookMeta("analysis");
  const widgets = useBookMeta("widget");
  const accounts = useBookMeta("accounts");
  const tags = useBookMeta("tags");
  const [activeKey, setActiveKey] = useState<string>();
  const [periodOverride, setPeriod] = useState<AnalysisPeriod>();
  const [customPeriod, setCustomPeriod] = useState<Extract<AnalysisPeriod, { unit: "custom" }>>(defaultCustomAnalysisPeriod);
  const activeButton = useRef<HTMLButtonElement>(null);
  const dateQuery = useLedgerQuery(enabled ? loadDates : undefined);
  const views = analysisViewChoices(analysis, t);
  const active = views.find(({ key }) => key === activeKey) ?? views[0];
  const view = active.config;
  const period = periodOverride ?? view.period ?? defaultAnalysisPeriod;
  const { from, to } = analysisRange(period);
  const { kind, accountKey, currency, tagKey } = view;
  const filters = useMemo<ReportFilters>(() => ({ from, to, kind, accountKey, currency, tagKey }), [from, to, kind, accountKey, currency, tagKey]);
  const widgetByKey = new Map(widgets.map((widget) => [widget.key, widget]));
  const visible = view.widgets.filter(({ type, key }) => type === "block" || widgetByKey.has(key));
  const activePosition = views.findIndex(({ key }) => key === active.key);
  const hasWidgets = visible.length > 0;
  const collectAmounts = visible.some(({ type, key }) => type === "block" && blockUsesPostings(key));
  const invalidRange = !!(from && to && from > to);
  const loadReport = useCallback((app: Pick<LedgerData, "readReportTransactions">) => app.readReportTransactions(filters), [filters]);
  const report = useLedgerQuery(enabled && hasWidgets && !invalidRange ? loadReport : undefined);
  const transactions = useMemo(() => report.data ? filterReportTransactions(report.data, filters) : [], [report.data, filters]);
  const data = useMemo(() => summarizeReport(transactions, collectAmounts), [transactions, collectAmounts]);
  const formatter = new Intl.NumberFormat(locale);
  const account = accounts.find(({ key }) => key === accountKey);
  const tag = tags.find(({ key }) => key === tagKey);
  const scope = [kind && t(kind), accountKey && accountLabel(account ?? { key: accountKey }, t), currency, tagKey && (tag?.name ?? tagKey)]
    .filter(Boolean).join(" · ");

  useLayoutEffect(() => {
    activeButton.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active.key, activePosition]);

  function choosePeriod(next: AnalysisPeriod) {
    setPeriod(next);
    if (next.unit === "custom") setCustomPeriod(next);
  }

  async function editView(params: { view: AnalysisView; isNew: boolean }) {
    const result = await dialogs.open(AnalysisViewEditorDialog, params);
    if (result.status === "confirmed") setActiveKey(result.value.key);
  }

  return (
    <>
      <div className="mb-3 grid min-w-0 gap-1.5">
        <div className="flex min-w-0 max-w-2xl items-center gap-1">
          <div role="group" aria-label={t("analysisViews")} className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto p-0.5">
            {views.map(({ key, label, config }) => (
              <button key={key} type="button" className={viewButton} aria-pressed={active.key === key}
                ref={active.key === key ? activeButton : undefined} title={label} onClick={() => {
                  if (active.key === key) return;
                  setActiveKey(key);
                  choosePeriod(config.period ?? period);
                }}><span className="truncate">{label}</span></button>
            ))}
          </div>
          <button type="button" className={iconButton} aria-label={t("analysisNewView")} title={t("analysisNewView")}
            onClick={() => { void editView({ view: { ...view, key: v7(), title: "", period }, isNew: true }); }}
            disabled={!ready || busy || invalidRange}>
            <Plus size={16} aria-hidden="true" />
          </button>
          <button type="button" className={iconButton} aria-label={t("analysisSortViews")} title={t("analysisSortViews")}
            onClick={() => {
              setActiveKey(active.key);
              void dialogs.open(AnalysisViewSortDialog, { views });
            }} disabled={!ready || busy}>
            <ListOrdered size={16} aria-hidden="true" />
          </button>
        </div>
        <AnalysisPeriodPicker period={period} dates={dateQuery.data ?? []} onChange={choosePeriod}
          onUnit={(unit) => {
            if (period.unit === unit) return;
            if (period.unit === "custom") setCustomPeriod(period);
            choosePeriod(unit === "custom" ? customPeriod : { unit, pick: 0 });
          }}
          action={(
            <button type="button" className={iconButton} aria-label={t("analysisEditView")} title={t("analysisEditView")}
              onClick={() => { void editView({ view, isNew: false }); }} disabled={!ready || busy}>
              <Pencil size={15} aria-hidden="true" />
            </button>
          )} />
        {invalidRange && <p className="text-sm text-danger" role="alert">{t("analysisInvalidRange")}</p>}
      </div>
      {scope && <p className="mb-2 text-xs text-soft wrap-anywhere">{scope}</p>}
      {(report.error || dateQuery.error) && <p className="text-sm text-danger wrap-anywhere" role="alert">{report.error ?? dateQuery.error}</p>}
      {report.loading && <p className="caption" role="status">{t("loadingTransactions")}</p>}
      {!invalidRange && (report.data || !hasWidgets) && (
        <section aria-label={t("widgetManagement")} className="grid items-start gap-3 sm:grid-cols-2">
          {visible.map((item) => {
            const key = analysisWidgetId(item);
            if (item.type === "widget") {
              const widget = widgetByKey.get(item.key);
              return widget && <WidgetCard key={key} widget={widget} transactions={transactions} accounts={accounts} />;
            }
            return (
              <section key={key} className="panel grid min-w-0 gap-3 p-4">
                <h2 className="font-semibold">{t(reportBlockLabels[item.key])}</h2>
                <ReportBlockContent block={item.key} data={data} accounts={accounts} formatter={formatter} />
              </section>
            );
          })}
          {ready && !visible.length && <p className="caption">{t("analysisEmptyLayout")}</p>}
        </section>
      )}
    </>
  );
}
