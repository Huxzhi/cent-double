import { Pencil, Plus, X } from "lucide-react";
import { useBookMeta, useLedger } from "@/app/store/ledger";
import { useIntl } from "@/app/locale";
import { widgetsForBook } from "@/app/store/ledger-widgets";
import { usePreference } from "@/app/store/preference";
import { isBuiltInWidget } from "@/app/store/widget";
import { usePopup } from "@/app/layout/popup-layout";
import { ledgerWidgetScope } from "./ledger-widget-filters";
import { LedgerWidgetEditorDialog } from "./ledger-widget-editor";

export function LedgerWidgetManagement() {
  const { data } = useLedger();
  const book = data.name;
  const ready = data.status === "ready";
  const { t } = useIntl();
  const { mainCurrency } = useBookMeta("book");
  const showMainCurrency = usePreference((state) => state.ledgerShowMainCurrency[book] ?? true);
  const setShowMainCurrency = usePreference((state) => state.setLedgerShowMainCurrency);
  const accounts = useBookMeta("accounts");
  const tags = useBookMeta("tags");
  const widgets = useBookMeta("widget");
  const hasCustomWidget = widgets.some(({ key }) => !isBuiltInWidget(key));
  const popup = usePopup();
  const items = usePreference((state) => widgetsForBook(state.ledgerWidgets, book));
  const save = usePreference((state) => state.saveLedgerWidget);
  const remove = usePreference((state) => state.removeLedgerWidget);
  const definitions = new Map(widgets.map(({ key, title }) => [key, title]));

  return (
    <div className="grid min-w-0 gap-4">
      <label className="panel flex min-h-11 items-center gap-3 p-4">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{t("ledgerShowMainCurrency")} · {mainCurrency}</span>
          <span className="caption block">{t("ledgerShowMainCurrencyHelp")}</span>
        </span>
        <input type="checkbox" role="switch" className="size-4 shrink-0 accent-accent" checked={showMainCurrency}
          onChange={(event) => setShowMainCurrency(book, event.target.checked)} />
      </label>
      <p className="caption">{t("ledgerWidgetsLocal")}</p>
      <button type="button" className="button button-primary justify-self-start"
        onClick={() => { void popup.open(LedgerWidgetEditorDialog, { entry: null }); }} disabled={!ready || !hasCustomWidget}>
        <Plus size={16} aria-hidden="true" />{t("ledgerAddWidget")}
      </button>
      {!!items.length && (
        <ul className="panel divide-y divide-line">
          {items.map((item) => {
            const title = definitions.get(item.widgetKey) ?? t("analysisUnavailableWidget");
            const scope = ledgerWidgetScope(item, { accounts, tags }, t);
            const label = `${title} · ${scope}`;
            return (
              <li key={item.id} className="flex min-w-0 flex-wrap items-center gap-1 px-2 py-2 sm:flex-nowrap">
                <div className="min-w-0 flex-1 pl-1">
                  <p className="font-medium wrap-anywhere">{title}</p>
                  <p className="text-xs text-soft wrap-anywhere">{scope}</p>
                </div>
                <label className="grid size-11 shrink-0 place-items-center">
                  <input type="checkbox" role="switch" className="size-4 accent-accent" checked={item.enabled}
                    aria-label={`${t("widgetEnabled")} · ${label}`} disabled={!ready}
                    onChange={(event) => save(book, { ...item, enabled: event.target.checked })} />
                </label>
                <button type="button" className="button size-11 p-0" aria-label={`${t("ledgerEditWidget")} · ${label}`}
                  disabled={!ready} onClick={() => { void popup.open(LedgerWidgetEditorDialog, { entry: item }); }}>
                  <Pencil size={16} aria-hidden="true" />
                </button>
                <button type="button" className="button size-11 p-0" aria-label={`${t("analysisRemoveWidget")} · ${label}`}
                  disabled={!ready} onClick={() => remove(book, item.id)}>
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {ready && (!hasCustomWidget || !items.length) && (
        <p className="caption">{t(hasCustomWidget ? "ledgerEmptyWidgets" : "widgetCreateOrCopy")}</p>
      )}
    </div>
  );
}
