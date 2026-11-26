import { CalendarDays, X } from "lucide-react";
import { useIntl } from "@/app/locale";
import type { DateRange } from "../../reports/local-day";

function DateBoundary({ label, clearLabel, placeholder, value, min, max, onChange }: {
  label: string;
  clearLabel: string;
  placeholder: string;
  value?: string;
  min?: string;
  max?: string;
  onChange: (value: string | undefined) => void;
}) {
  return (
    <div className="flex min-h-8 min-w-0 items-stretch rounded-lg border border-line">
      <label className="relative flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg px-2 focus-within:outline-2 focus-within:outline-accent">
        <CalendarDays size={13} className={`shrink-0 text-soft ${value ? "max-[359px]:hidden" : ""}`} aria-hidden="true" />
        <span title={value} className="min-w-0 truncate text-xs font-medium tabular-nums">{value || placeholder}</span>
        <input type="date" aria-label={label} value={value ?? ""} min={min} max={max}
          className="absolute inset-0 size-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full"
          onChange={(event) => onChange(event.target.value || undefined)} />
      </label>
      {value && (
        <button type="button" className="grid min-w-8 shrink-0 place-items-center rounded-r-lg text-soft hover:bg-inset"
          aria-label={clearLabel} onClick={(event) => {
            event.currentTarget.parentElement?.querySelector("input")?.focus();
            onChange(undefined);
          }}>
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

interface Props {
  value: DateRange;
  onChange: (range: DateRange) => void;
}

export function DateRangeFields({ value: { from, to }, onChange }: Props) {
  const { t } = useIntl();
  return (
    <div role="group" aria-label={t("analysisDateRange")} className="@container max-w-sm">
      <div className="grid grid-cols-1 items-center gap-1.5 @min-[18rem]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <DateBoundary label={t("fromDate")} clearLabel={t("analysisClearFrom")} placeholder={t("analysisEarliest")} value={from} max={to}
          onChange={(from) => onChange({ from, to })} />
        <span className="hidden text-soft @min-[18rem]:block" aria-hidden="true">–</span>
        <DateBoundary label={t("toDate")} clearLabel={t("analysisClearTo")} placeholder={t("analysisLatest")} value={to} min={from}
          onChange={(to) => onChange({ from, to })} />
      </div>
    </div>
  );
}
