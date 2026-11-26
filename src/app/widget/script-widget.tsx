import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CalendarDays, ChartColumn, ChartLine, ChartPie, LayoutGrid, Table2 } from "lucide-react";
import { v7 } from "uuid";
import { useIntl } from "@/app/locale";
import { useBookMeta, useLedger } from "@/app/store/ledger";
import { usePreference } from "@/app/store/preference";
import { approvedWidgetGrants, readWidgetScript, widgetScriptGrantKey } from "@/app/store/widget-script";
import type { WidgetScriptHeader } from "@/app/store/widget-script";
import { accountLabel } from "@/app/accounts/account-labels";
import { readWidgetReport } from "@/reports/widget-report";
import type { WidgetView, WidgetViews } from "@/app/store/widget-output";
import { runWidgetScript } from "./script-runtime";
import type { ScriptRunResult } from "./script-runtime";
import type { WidgetScope } from "./widget-card";
import { WidgetControls } from "./widget-output";

type ScriptProps = WidgetScope & {
  title: string;
  script: string;
  scopeLabel?: string;
  renderOutput: (output: Pick<ScriptRunResult, "chart" | "table">, titleInset?: number) => ReactNode;
};

const viewIcons = {
  "layout-grid": LayoutGrid, "table-2": Table2, "calendar-days": CalendarDays,
  "chart-line": ChartLine, "chart-pie": ChartPie, "chart-column": ChartColumn,
} satisfies Record<WidgetViews["simple"]["icon"], typeof LayoutGrid>;

const viewToggleSize = 32;

function WidgetViewToggle({ view, views, onToggle }: {
  view: WidgetView;
  views?: WidgetViews;
  onToggle: () => void;
}) {
  const { t } = useIntl();
  const target = view === "simple" ? "detail" : "simple";
  const next = views?.[target];
  const Icon = next ? viewIcons[next.icon] : target === "detail" ? Table2 : LayoutGrid;
  const label = next?.label ?? t(target === "detail" ? "widgetChartDetail" : "widgetChartSimple");
  return (
    <button
      type="button"
      className="absolute top-0 left-0 z-10 grid cursor-pointer place-items-center rounded-md text-soft hover:bg-inset hover:text-ink active:bg-selection"
      style={{ width: viewToggleSize, height: viewToggleSize }}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <Icon size={14} aria-hidden="true" />
    </button>
  );
}

function ActiveScript({ title, script, header, transactions, accounts, renderOutput, scopeLabel, view, onToggle }:
  ScriptProps & { header: WidgetScriptHeader; view: WidgetView; onToggle: () => void }) {
  const { locale, t } = useIntl();
  const tags = useBookMeta("tags");
  const { data, actions } = useLedger();
  const target = useRef<HTMLDivElement>(null);
  const writeTarget = useRef<HTMLDivElement>(null);
  const stopWrite = useRef<() => void>(undefined);
  const [run, setRun] = useState<{ view: WidgetView; result: ScriptRunResult }>();
  const [running, setRunning] = useState(false);
  const [selection, setSelection] = useState<Readonly<Record<string, string>>>({});
  const readReport = useCallback((query: unknown) => readWidgetReport(query, transactions, accounts), [transactions, accounts]);
  const [writeStatus, setWriteStatus] = useState<{ pending?: true; error?: string; saved?: true }>();
  const scope = useMemo(() => {
    const accountNames = new Map(accounts.map((account) => [account.key, accountLabel(account, t)]));
    const tagNames = new Map(tags.map(({ key, name }) => [key, name]));
    return {
      locale,
      transactions: transactions.map(({ original, postings }) => ({
        ...original,
        postings: postings.map((posting) => ({
          ...posting, accountName: accountNames.get(posting.accountKey) ?? accountLabel({ key: posting.accountKey }, t),
        })),
        tagNames: original.tags.map((key) => tagNames.get(key) ?? key),
      })),
      accounts: accounts.map((account) => ({ ...account, name: accountNames.get(account.key) })),
      tags,
    };
  }, [accounts, locale, t, tags, transactions]);

  useEffect(() => {
    if (!target.current) return;
    setRunning(true);
    return runWidgetScript(target.current, { title, script, header, scope, mode: "render", view, selection, readReport }, (result) => {
      setRun({ view, result });
      setRunning(false);
    });
  }, [title, script, header, scope, view, selection, readReport]);

  useEffect(() => () => stopWrite.current?.(), []);

  function runWrite() {
    if (!writeTarget.current || stopWrite.current || data.operation) return;
    setWriteStatus({ pending: true });
    const newTransactionId = v7();
    stopWrite.current = runWidgetScript(writeTarget.current, { title, script, header, scope, mode: "write", newTransactionId,
      view, selection, readReport }, (outcome) => {
      stopWrite.current?.();
      stopWrite.current = undefined;
      const change = outcome.write;
      if (outcome.error || !change) {
        setWriteStatus({ error: outcome.error ?? t("widgetScriptNoWrite") });
        return;
      }
      const id = change.payload.transactionId;
      const expected = transactions.find(({ original }) => original.id === id)?.original;
      if (!expected && (change.action !== "set" || id !== newTransactionId)) {
        setWriteStatus({ error: t("widgetScriptWriteOutsideScope") });
        return;
      }
      void actions.saveTransaction(change, expected).then(
        () => setWriteStatus({ saved: true }),
        (error: unknown) => setWriteStatus({ error: error instanceof Error ? error.message : String(error) }),
      );
    });
  }

  const result = run?.view === view ? run.result : undefined;
  const controls = run?.result.controls;
  const views = run?.result.views;
  const showViewToggle = !!run && views !== null;
  const failure = writeStatus?.error ?? result?.error;
  const chart = result?.chart?.option;
  const hasOutput = !!(chart || result?.table);
  const markupOnly = result?.hasMarkup && !hasOutput;
  // Calendar weekday labels start above the calendar grid.
  const calendarHeader = chart?.calendar && (chart.calendar.top ?? 0) - (chart.calendar.dayLabel?.margin ?? 8);
  const overlayChart = chart?.title && chart.legend?.top === undefined &&
    (chart.grid?.top ?? viewToggleSize) >= viewToggleSize &&
    (calendarHeader === undefined || calendarHeader >= viewToggleSize + 14);

  return (
    <div className="grid min-w-0 gap-2" aria-busy={running}>
      {(result?.title || scopeLabel) && (
        <header className="text-center">
          {result?.title && <h2 className="font-semibold wrap-anywhere">{result.title}</h2>}
          {scopeLabel && <p className="text-xs text-soft wrap-anywhere">{scopeLabel}</p>}
        </header>
      )}
      {!!controls?.length && <WidgetControls controls={controls} selection={selection} onChange={(key, value) =>
        setSelection((current) => ({ ...current, [key]: value }))} />}
      <div className="relative grid min-w-0" style={markupOnly && showViewToggle ? { paddingTop: viewToggleSize } : undefined}>
        <div ref={target} hidden={!result?.hasMarkup} className={hasOutput ? "mb-2" : undefined} />
        <div className={markupOnly ? undefined : "relative grid min-w-0 gap-2"}
          style={!markupOnly && !overlayChart && showViewToggle ? { paddingTop: viewToggleSize } : undefined}>
          {showViewToggle && <WidgetViewToggle view={view} views={views} onToggle={onToggle} />}
          {!result && <p className="caption" role="status">{t("widgetScriptRunning")}</p>}
          {hasOutput && result && renderOutput(result, overlayChart && showViewToggle ? viewToggleSize + 4 : undefined)}
          {view === "detail" && result && !hasOutput && !result.hasMarkup && !failure &&
            <p className="caption">{t("widgetScriptNoDetail")}</p>}
        </div>
      </div>
      {failure && <p className="text-sm text-danger wrap-anywhere" role="alert">
        {failure === "timeout" ? t("widgetScriptTimeout") :
          failure === "output" ? t("widgetScriptInvalidOutput") : `${t("widgetScriptError")} · ${failure}`}
      </p>}
      {header.grants.includes("write:transactions") && (
        <>
          <div hidden ref={writeTarget} />
          <button className="button justify-self-start" type="button" disabled={!!writeStatus?.pending || !!data.operation}
            onClick={runWrite}>{t("widgetScriptRunWrite")}</button>
          {writeStatus?.saved && <p className="caption" role="status">{t("saved")}</p>}
        </>
      )}
    </div>
  );
}

export function ScriptWidget({ widgetKey, ...props }: ScriptProps & { widgetKey: string }) {
  const { t } = useIntl();
  const { data } = useLedger();
  const [view, setView] = useState<WidgetView>("simple");
  const grantKey = widgetScriptGrantKey(data.name, widgetKey);
  const approval = usePreference((state) => state.widgetScriptGrants[grantKey]);
  const header = useMemo(() => readWidgetScript(props.script), [props.script]);
  if (!header) return <p className="text-sm text-danger" role="alert">{t("widgetScriptInvalidPermissions")}</p>;
  if (approvedWidgetGrants(approval, props.script, header.grants).length < header.grants.length) {
    return (
      <div className="grid gap-2">
        {props.scopeLabel && <p className="text-center text-xs text-soft wrap-anywhere">{props.scopeLabel}</p>}
        <p className="caption wrap-anywhere" role="status"><strong>{props.title}</strong> · {t("widgetPermissionRequired")}</p>
      </div>
    );
  }
  return (
    <ActiveScript key={props.script} {...props} header={header} view={view}
      onToggle={() => setView((current) => current === "simple" ? "detail" : "simple")} />
  );
}
