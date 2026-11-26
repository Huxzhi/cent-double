import { X } from "lucide-react";
import { analysisWidgetId, analysisWidgetReferences } from "@/app/store/analysis";
import type { AnalysisWidget } from "@/app/store/analysis";
import { reportBlocks } from "@/app/store/report-fields";
import { isBuiltInWidget } from "@/app/store/widget";
import type { LedgerWidget } from "@/app/store/widget";
import { useIntl } from "@/app/locale";
import { SortableList } from "../components/sortable-list";
import { reportBlockLabels } from "../report/report-block";

interface Props {
  available: readonly LedgerWidget[];
  value: readonly AnalysisWidget[];
  busy: boolean;
  onChange: (widgets: AnalysisWidget[]) => void;
}

export function AnalysisWidgetChoices({ available, value, busy, onChange }: Props) {
  const { t } = useIntl();
  const customWidgets = available.filter(({ key }) => !isBuiltInWidget(key));
  const options = analysisWidgetReferences(reportBlocks.filter((block) => block !== "accountTotals"), customWidgets);
  const ordered = new Map(value.map((item) => [analysisWidgetId(item), item]));
  const toAdd = options.filter((option) => !ordered.has(analysisWidgetId(option)));
  const widgetNames = new Map(available.map(({ key, title }) => [key, title]));
  const label = (item: AnalysisWidget) => item.type === "block" ? t(reportBlockLabels[item.key])
    : widgetNames.get(item.key) ?? t("analysisUnavailableWidget");

  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-2 text-sm font-semibold">{t("widgetManagement")}</legend>
      {!!value.length && <SortableList items={value.map((item) => {
        const id = analysisWidgetId(item);
        return {
          id,
          label: label(item),
          action: (
            <button type="button" className="button size-11 border-transparent p-0 text-soft"
              aria-label={`${t("analysisRemoveWidget")} · ${label(item)}`} disabled={busy}
              onClick={() => onChange(value.filter((candidate) => analysisWidgetId(candidate) !== id))}>
              <X size={16} aria-hidden="true" />
            </button>
          ),
        };
      })} disabled={busy}
        onChange={(ids) => onChange(ids.flatMap((id) => ordered.get(id) ?? []))} />}
      {!!toAdd.length && (
        <select className="control" aria-label={t("analysisAddWidget")} value="" disabled={busy} onChange={(event) => {
          const item = toAdd.find((candidate) => analysisWidgetId(candidate) === event.target.value);
          if (item) onChange([...value, item]);
        }}>
          <option value="">{t("analysisAddWidget")}</option>
          {toAdd.map((item) => <option key={analysisWidgetId(item)} value={analysisWidgetId(item)}>{label(item)}</option>)}
        </select>
      )}
      {!customWidgets.length && <p className="caption">{t("widgetCreateOrCopy")}</p>}
    </fieldset>
  );
}
