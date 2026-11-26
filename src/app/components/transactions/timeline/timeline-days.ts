import type { EntryAccount } from "@/domain/account";
import type { Posting } from "@/domain/posting";
import type { TransactionProjection } from "@/domain/transaction-projection";
import { summarizeAccountTotals } from "../../../../reports/account-totals";
import { zeroAmount } from "../../../../reports/decimal-amount";

type TimelineItem = { key: string; date: string } | { key: string; row: TransactionProjection; last: boolean };

export function timelineItems(rows: readonly TransactionProjection[], hasMore: boolean): TimelineItem[] {
  const items: TimelineItem[] = [];
  let previousDate: string | undefined;
  for (const [index, row] of rows.entries()) {
    const date = row.time.slice(0, 10);
    if (date !== previousDate) items.push({ key: `day:${row.id}`, date });
    items.push({ key: row.id, row, last: !hasMore && index === rows.length - 1 });
    previousDate = date;
  }
  return items;
}

export function summarizeTimelineDays(rows: readonly TransactionProjection[], accounts: readonly EntryAccount[]) {
  const days = new Map<string, Posting[]>();
  for (const row of rows) {
    const date = row.time.slice(0, 10);
    const postings = days.get(date) ?? [];
    for (const posting of row.postings) postings.push(posting);
    days.set(date, postings);
  }
  return new Map([...days].map(([date, postings]) => {
    const totals = new Map(summarizeAccountTotals(postings, accounts).map((total) => [total.currency, total]));
    for (const { currency } of postings) {
      if (!totals.has(currency)) totals.set(currency, { currency, income: zeroAmount, expense: zeroAmount });
    }
    return [date, [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency))];
  }));
}

export function timelineDateFormatter(locale: string, today: string) {
  const absolute = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const todayTime = Date.parse(`${today}T00:00:00Z`);
  return (day: string) => {
    const time = Date.parse(`${day}T00:00:00Z`);
    const difference = Math.round((time - todayTime) / 86_400_000);
    return Math.abs(difference) <= 2 ? relative.format(difference, "day") : absolute.format(time);
  };
}
