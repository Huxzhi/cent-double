import type { EntryAccount } from "@/domain/account";
import type { Posting } from "@/domain/posting";
import type { TransactionKind } from "@/domain/transaction";
import { addAmounts, compareAmounts, decimalAmount, zeroAmount } from "./decimal-amount";
import type { Decimal } from "./decimal-amount";
import { incomeExpenseAmount } from "./account-totals";
import type { IncomeExpenseAccountType } from "./account-totals";
import type { ReportTransaction } from "./report-data";

type MovementKind = IncomeExpenseAccountType;
type Movement = { type: MovementKind; accountKey?: string; amount: Decimal; currency: string; day: string };
export const cashflowSeries = ["income", "expense", "net"] as const;
type TrendOptions = { metric: "cashflow" | "count"; interval: "auto" | "day" | "month"; series?: readonly (typeof cashflowSeries)[number][] };
type CategoryOptions = { metric: "expense" | "income" | "count"; order?: "asc" | "desc"; positiveOnly?: boolean };
export type SeriesKey = MovementKind | "net" | "count";
export type TrendGroup = {
  currency?: string;
  buckets: string[];
  series: { key: SeriesKey; values: Decimal[] }[];
};
export type CategoryGroup = {
  currency?: string;
  rows: { category: string | null; value: Decimal }[];
};

const dayMilliseconds = 86_400_000;
const byDay = (time: string) => time.slice(0, 10);
const typeForAccount = (accounts: readonly EntryAccount[]) => new Map(accounts.map(({ key, type }) => [key, type]));
const countAsAmount = (count: number): Decimal => ({ units: BigInt(count), scale: 0 });

function movements(transactions: readonly ReportTransaction[], accounts: readonly EntryAccount[]) {
  const accountTypes = typeForAccount(accounts);
  const result: Movement[] = [];
  for (const { time, kind, postings } of transactions) {
    const day = byDay(time);
    const categorizedUnits = new Set<string>();
    const byCurrency = new Map<string, Posting[]>();
    for (const posting of postings) {
      const type = accountTypes.get(posting.accountKey);
      if (type === "income" || type === "expense") {
        result.push({ type, accountKey: posting.accountKey, currency: posting.currency, day,
          amount: incomeExpenseAmount(type, posting) });
        categorizedUnits.add(posting.currency);
      }
      const group = byCurrency.get(posting.currency) ?? [];
      group.push(posting);
      byCurrency.set(posting.currency, group);
    }
    if (kind !== "expense" && kind !== "income") continue;
    const normal = kind === "expense" ? "debit" : "credit";
    for (const [currency, group] of byCurrency) {
      if (categorizedUnits.has(currency)) continue;
      const preferred = group.filter(({ side }) => side === normal);
      const selected = preferred.length ? preferred : group;
      for (const posting of selected) {
        result.push({ type: kind, accountKey: accountTypes.has(posting.accountKey) ? undefined : posting.accountKey,
          currency, day, amount: decimalAmount(posting.amount) });
      }
    }
  }
  return result;
}

function shiftBucket(bucket: string, interval: "day" | "month", offset: number) {
  const date = new Date(`${interval === "month" ? bucket + "-01" : bucket}T00:00:00Z`);
  if (interval === "month") date.setUTCMonth(date.getUTCMonth() + offset);
  else date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, interval === "month" ? 7 : 10);
}

function timeline(days: readonly string[], interval: TrendOptions["interval"]) {
  const first = days[0];
  const last = days.at(-1);
  const span = first && last ? (Date.parse(last) - Date.parse(first)) / dayMilliseconds : 0;
  const unit = interval === "auto" ? span > 62 ? "month" : "day" : interval;
  const bucket = (day: string) => unit === "month" ? day.slice(0, 7) : day;
  const active = [...new Set(days.map(bucket))];
  const fillEveryBucket = span <= (unit === "month" ? 366 * 5 : 366);
  const buckets: string[] = [];
  for (const key of active) {
    const previous = buckets.at(-1);
    if (previous) {
      const after = shiftBucket(previous, unit, 1);
      if (fillEveryBucket) {
        for (let empty = after; empty < key; empty = shiftBucket(empty, unit, 1)) buckets.push(empty);
      } else if (after < key) {
        // The two edges preserve the zero segment without materializing a long empty interval.
        buckets.push(after);
        const before = shiftBucket(key, unit, -1);
        if (before > after) buckets.push(before);
      }
    }
    buckets.push(key);
  }
  return { buckets, bucket };
}

export function trendChartData(chart: TrendOptions, transactions: readonly ReportTransaction[], accounts: readonly EntryAccount[]): TrendGroup[] {
  const dates = transactions.map(({ time }) => byDay(time)).sort();
  const { buckets, bucket } = timeline(dates, chart.interval);
  if (!buckets.length) return [];
  if (chart.metric === "count") {
    const counts = new Map<string, number>();
    for (const day of dates) {
      const key = bucket(day);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [{ buckets, series: [{ key: "count", values: buckets.map((key) => countAsAmount(counts.get(key) ?? 0)) }] }];
  }
  const byCurrency = new Map<string, Map<string, Record<MovementKind, Decimal>>>();
  for (const { currency, day, type, amount } of movements(transactions, accounts)) {
    const days = byCurrency.get(currency) ?? new Map();
    const key = bucket(day);
    const amounts = days.get(key) ?? { income: zeroAmount, expense: zeroAmount };
    amounts[type] = addAmounts(amounts[type], amount);
    days.set(key, amounts);
    byCurrency.set(currency, days);
  }
  return [...byCurrency].sort(([a], [b]) => a.localeCompare(b)).map(([currency, days]) => {
    const income = buckets.map((key) => days.get(key)?.income ?? zeroAmount);
    const expense = buckets.map((key) => days.get(key)?.expense ?? zeroAmount);
    const net = income.map((amount, index) => addAmounts(amount, { ...expense[index], units: -expense[index].units }));
    const values = { income, expense, net };
    return { currency, buckets, series: (chart.series ?? cashflowSeries).map((key) => ({ key, values: values[key] })) };
  });
}

export function categoryChartData(chart: CategoryOptions, transactions: readonly ReportTransaction[], accounts: readonly EntryAccount[]): CategoryGroup[] {
  const direction = chart.order === "asc" ? 1 : -1;
  if (chart.metric === "count") {
    const counts = new Map<TransactionKind, number>();
    for (const { kind } of transactions) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    const rows = [...counts].sort(([, a], [, b]) => direction * (a - b)).map(([category, count]) => ({ category, value: countAsAmount(count) }));
    return rows.length ? [{ rows }] : [];
  }
  const amounts = new Map<string, Map<string | null, Decimal>>();
  for (const { type, currency, accountKey, amount } of movements(transactions, accounts)) {
    if (type !== chart.metric) continue;
    const categories = amounts.get(currency) ?? new Map<string | null, Decimal>();
    const key = accountKey ?? null;
    categories.set(key, addAmounts(categories.get(key) ?? zeroAmount, amount));
    amounts.set(currency, categories);
  }
  return [...amounts].sort(([a], [b]) => a.localeCompare(b)).flatMap(([currency, grouped]) => {
    const rows = [...grouped].filter(([, { units }]) => chart.positiveOnly ? units > 0n : units !== 0n)
      .sort(([, a], [, b]) => direction * compareAmounts(a, b)).map(([category, value]) => ({ category, value }));
    return rows.length ? [{ currency, rows }] : [];
  });
}
