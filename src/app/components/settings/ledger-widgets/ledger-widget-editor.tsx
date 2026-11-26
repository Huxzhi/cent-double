import { useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { v7 } from "uuid";
import { useBookMeta, useLedger } from "@/app/store/ledger";
import { defineDialog } from "@/app/store/dialogs";
import type { DialogProps } from "@/app/store/dialogs";
import { PopupLayout } from "@/app/layout/popup-layout";
import { useIntl } from "@/app/locale";
import { ledgerWidgetPeriods } from "@/app/store/ledger-widgets";
import type { LedgerWidgetPreference } from "@/app/store/ledger-widgets";
import { usePreference } from "@/app/store/preference";
import { defaultWidgetScripts, isBuiltInWidget } from "@/app/store/widget";
import { DateRangeFields } from "../../date-range-fields";
import { TransactionFiltersFields } from "../../transaction-filters";
import { ledgerWidgetPeriodLabels } from "./ledger-widget-filters";

function LedgerWidgetEditor({ params: { entry }, dialog }: DialogProps<{ entry: LedgerWidgetPreference | null }, LedgerWidgetPreference>) {
  const { data } = useLedger();
  const save = usePreference((state) => state.saveLedgerWidget);
  const { t } = useIntl();
  const accounts = useBookMeta("accounts");
  const currencies = useBookMeta("currency");
  const tags = useBookMeta("tags");
  const widgets = useBookMeta("widget").filter(({ key }) => key === entry?.widgetKey || !isBuiltInWidget(key));
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<LedgerWidgetPreference>(() => entry ?? {
    id: v7(), widgetKey: "", enabled: true, period: "thisMonth",
  });
  const [error, setError] = useState("");
  const custom = typeof draft.period === "object" ? draft.period : undefined;
  const invalidRange = !!(custom?.from && custom.to && custom.from > custom.to);
  const chosen = widgets.some(({ key }) => key === draft.widgetKey);

  useLayoutEffect(() => {
    form.current?.scrollIntoView({ block: "start" });
  }, []);

  function update(patch: Partial<LedgerWidgetPreference>) {
    setDraft((previous) => ({ ...previous, ...patch }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen || invalidRange) return;
    setError("");
    try {
      save(data.name, draft);
      dialog.resolve(draft);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  return (
    <PopupLayout title={t(entry ? "ledgerEditWidget" : "ledgerAddWidget")}>
      <form ref={form} className="panel grid gap-3 p-4" onSubmit={submit}>
        <label className="field">
          {t("ledgerChooseWidget")}
          <select className="control" required value={draft.widgetKey} onChange={(event) => {
            const widgetKey = event.target.value;
            const widget = widgets.find(({ key }) => key === widgetKey);
            update(!entry && widget?.script === defaultWidgetScripts.accountTotals.script ? { widgetKey, period: "last7Days" } : { widgetKey });
          }}>
            <option value="">{t("ledgerChooseWidget")}</option>
            {widgets.map(({ key, title }) => <option key={key} value={key}>{title}</option>)}
            {draft.widgetKey && !chosen && <option value={draft.widgetKey} disabled>{t("analysisUnavailableWidget")}</option>}
          </select>
        </label>
        <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">{t("analysisFilters")}</legend>
          <label className="field sm:col-span-2">
            {t("widgetPeriod")}
            <select className="control" value={typeof draft.period === "string" ? draft.period : "custom"} onChange={(event) => {
              const period = ledgerWidgetPeriods.find((option) => option === event.target.value);
              if (period) update({ period: period === "custom" ? { unit: "custom" } : period });
            }}>
              {ledgerWidgetPeriods.map((period) => <option key={period} value={period}>{t(ledgerWidgetPeriodLabels[period])}</option>)}
            </select>
          </label>
          {custom && (
            <div className="grid min-w-0 gap-1.5 sm:col-span-2">
              <DateRangeFields value={custom} onChange={(range) => update({ period: { ...range, unit: "custom" } })} />
              {invalidRange && <p className="text-sm text-danger" role="alert">{t("analysisInvalidRange")}</p>}
            </div>
          )}
          <TransactionFiltersFields accounts={accounts} currencies={currencies} tags={tags} value={draft} onChange={update} />
        </fieldset>
        {error && <p className="text-sm text-danger wrap-anywhere" role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="button" onClick={() => { dialog.cancel(); }}>{t("cancel")}</button>
          <button type="submit" className="button button-primary" disabled={!chosen || invalidRange}>{t("saveShort")}</button>
        </div>
      </form>
    </PopupLayout>
  );
}


export const LedgerWidgetEditorDialog = defineDialog({ component: LedgerWidgetEditor });
