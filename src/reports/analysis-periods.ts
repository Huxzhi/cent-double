import type { AnalysisPeriod } from "@/app/store/analysis";
import { calendarRange, localDay } from "./local-day";
import type { DateRange } from "./local-day";

type CalendarPeriod = Exclude<AnalysisPeriod, { unit: "custom" }>;

export function analysisRange(period: AnalysisPeriod, now = new Date()): DateRange {
  return period.unit === "custom" ? { from: period.from, to: period.to }
    : calendarRange(period.unit, period.pick, localDay(now));
}

export function calendarChoices(period: CalendarPeriod, dates: readonly string[], today: string) {
  const { unit, pick } = period;
  const recent = (unit === "week" ? [0, 1, 2] : [0, 1]).map((offset) => ({ pick: offset, ...calendarRange(unit, offset, today) }));
  const known = new Set(recent.map(({ from }) => from));
  const datesToOffer = unit === "week" ? [] : dates;
  const older = new Set<string>();
  for (const day of datesToOffer) {
    const start = unit === "month" ? day.slice(0, 7) + "-01" : day.slice(0, 4) + "-01-01";
    if (!known.has(start)) older.add(start);
  }
  if (typeof pick === "string" && !older.has(pick)) older.add(pick);
  return [...recent, ...[...older].sort((a, b) => b.localeCompare(a)).map((date) => ({ pick: date, ...calendarRange(unit, date, today) }))];
}
