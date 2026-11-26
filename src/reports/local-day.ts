type CalendarUnit = "week" | "month" | "year";
export type DateRange = { from?: string; to?: string };

export function localDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const dayMilliseconds = 86_400_000;
const asDate = (value: string) => new Date(`${value}T00:00:00Z`);
const asDay = (date: Date) => date.toISOString().slice(0, 10);
const shiftDays = (date: Date, amount: number) => new Date(date.getTime() + amount * dayMilliseconds);

export function calendarRange(unit: CalendarUnit, pick: number | string, today: string) {
  const anchor = asDate(typeof pick === "number" ? today : pick);
  const offset = typeof pick === "number" ? pick : 0;
  if (unit === "week") {
    const monday = shiftDays(anchor, -((anchor.getUTCDay() + 6) % 7) - 7 * offset);
    return { from: asDay(monday), to: asDay(shiftDays(monday, 6)) };
  }
  if (unit === "month") {
    anchor.setUTCDate(1);
    anchor.setUTCMonth(anchor.getUTCMonth() - offset);
  } else {
    anchor.setUTCMonth(0, 1);
    anchor.setUTCFullYear(anchor.getUTCFullYear() - offset);
  }
  const next = new Date(anchor);
  next.setUTCMonth(next.getUTCMonth() + (unit === "year" ? 12 : 1));
  return { from: asDay(anchor), to: asDay(shiftDays(next, -1)) };
}

export function recentDaysRange(today: string, days: number) {
  return { from: asDay(shiftDays(asDate(today), 1 - days)), to: today };
}
