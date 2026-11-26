import type { ReactNode } from "react";
import { calendarUnits } from "@/app/store/analysis";
import type { AnalysisPeriod } from "@/app/store/analysis";
import { useIntl } from "@/app/locale";
import { DateRangeFields } from "../components/date-range-fields";
import { localDay } from "../../reports/local-day";
import { calendarChoices } from "../../reports/analysis-periods";

const units = [...calendarUnits, "custom"] as const;
const unitLabels = { week: "analysisWeek", month: "analysisMonth", year: "analysisYear", custom: "analysisCustom" } as const;
const recentLabels = {
  week: ["analysisThisWeek", "analysisLastWeek", "analysisTwoWeeksAgo"],
  month: ["widgetThisMonth", "analysisLastMonth"],
  year: ["analysisThisYear", "analysisLastYear"],
} as const;

const chip = "button min-h-8 whitespace-nowrap px-2.5 py-0.5 text-xs aria-pressed:border-accent aria-pressed:bg-selection aria-pressed:text-accent";

interface Props {
  period: AnalysisPeriod;
  dates: readonly string[];
  action: ReactNode;
  onUnit: (unit: AnalysisPeriod["unit"]) => void;
  onChange: (period: AnalysisPeriod) => void;
}

export function AnalysisPeriodPicker({ period, dates, action, onUnit, onChange }: Props) {
  const { locale, t } = useIntl();
  const today = localDay(new Date());
  const shortDate = new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric", timeZone: "UTC" });
  const shortMonth = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  const fullMonth = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" });
  const year = new Intl.DateTimeFormat(locale, { year: "numeric", timeZone: "UTC" });
  const formatDate = (date: string, format: Intl.DateTimeFormat) => format.format(new Date(`${date}T00:00:00Z`));
  const choices = period.unit === "custom" ? [] : calendarChoices(period, dates, today);

  return (
    <>
      <div className="flex max-w-sm items-center gap-2">
        <div role="group" aria-label={t("analysisPeriod")} className="grid flex-1 grid-cols-4 gap-0.5 rounded-lg bg-inset p-0.5">
          {units.map((unit) => (
            <button key={unit} type="button" aria-pressed={period.unit === unit} onClick={() => onUnit(unit)}
              className="min-h-8 rounded-md text-xs font-medium text-soft hover:text-ink aria-pressed:bg-panel aria-pressed:text-accent aria-pressed:shadow-sm">
              {t(unitLabels[unit])}
            </button>
          ))}
        </div>
        {action}
      </div>
      {period.unit === "custom" ? (
        <DateRangeFields value={period} onChange={(range) => onChange({ ...range, unit: "custom" })} />
      ) : (
        <div role="group" aria-label={t("analysisDateRange")} className="flex min-w-0 gap-1.5 overflow-x-auto p-0.5">
          {choices.map(({ pick, from, to }) => {
            const format = period.unit !== "month" ? year : from.slice(0, 4) === today.slice(0, 4) ? shortMonth : fullMonth;
            const label = typeof pick === "number" ? t(recentLabels[period.unit][pick]) : formatDate(from, format);
            return (
              <button key={pick} type="button" aria-pressed={pick === period.pick}
                className={`${chip} ${period.unit === "week" ? "min-w-16 flex-col gap-0" : ""}`} title={`${from} – ${to}`}
                onClick={() => onChange({ unit: period.unit, pick })}>
                {label}
                {period.unit === "week" && <time dateTime={to} className="text-xs font-normal tabular-nums">{formatDate(to, shortDate)}</time>}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
