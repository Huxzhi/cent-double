import { useIntl } from "@/app/locale";
import type { ChartTable, WidgetControl } from "@/app/store/widget-output";

export function WidgetDataTable({ table }: { table: ChartTable }) {
  const { t } = useIntl();
  return (
    <div aria-label={t("widgetChartData")} className="max-h-72 min-w-0 overflow-auto text-xs text-soft">
      <table className="w-full border-collapse text-right tabular-nums">
        {table.caption && <caption className="py-1 text-left font-semibold text-ink">{table.caption}</caption>}
        <thead className="sticky top-0 bg-panel">
          <tr>
            <th scope="col" className="px-1.5 py-2 text-left">{table.label}</th>
            {table.columns.map((name, index) => <th key={index} scope="col" className="px-1.5 py-2">{name}</th>)}
          </tr>
        </thead>
        <tbody>{table.rows.map(({ label, values }, index) => (
          <tr key={index} className="border-t border-line">
            <th scope="row" className="px-1.5 py-2 text-left font-normal wrap-anywhere">{label}</th>
            {values.map((value, column) => <td key={column} className="px-1.5 py-2">{value}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function WidgetControls({ controls, selection, onChange }: {
  controls: readonly WidgetControl[];
  selection: Readonly<Record<string, string>>;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {controls.map(({ key, label, display, value, options }) => {
        const selected = Object.hasOwn(selection, key) && options.some((option) => option.value === selection[key]) ? selection[key] : value;
        return display === "buttons" ? (
          <div key={key} role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-0.5 rounded-lg bg-inset p-0.5">
            {options.map((option) => (
              <button key={option.value} type="button" aria-pressed={selected === option.value}
                onClick={() => { if (selected !== option.value) onChange(key, option.value); }}
                className="min-h-9 max-w-full wrap-anywhere rounded-md px-2.5 text-xs font-medium text-soft hover:text-ink aria-pressed:bg-panel aria-pressed:text-accent aria-pressed:shadow-sm">
                {option.label}
              </button>
            ))}
          </div>
        ) : (
          <select key={key} aria-label={label} className="control min-h-9 w-fit max-w-full py-1 text-xs"
            value={selected} onChange={(event) => onChange(key, event.target.value)}>
            {options.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
          </select>
        );
      })}
    </div>
  );
}
