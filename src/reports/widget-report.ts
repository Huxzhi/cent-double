import { z } from "zod";
import type { EntryAccount } from "../domain/account";
import { summarizeAccountTotals } from "./account-totals";
import { cashflowSeries, categoryChartData, trendChartData } from "./chart-data";
import type { ReportTransaction } from "./report-data";

const reportQuery = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("trend"),
    metric: z.enum(["cashflow", "count"]),
    interval: z.enum(["auto", "day", "month"]),
    series: z.array(z.enum(cashflowSeries)).min(1).max(cashflowSeries.length).optional(),
  }),
  z.strictObject({
    type: z.literal("categories"), metric: z.enum(["expense", "income", "count"]),
    order: z.enum(["asc", "desc"]).optional(), positiveOnly: z.boolean().optional(),
  }),
  z.strictObject({ type: z.literal("accountTotals") }),
]);

export function readWidgetReport(input: unknown, transactions: readonly ReportTransaction[], accounts: readonly EntryAccount[]) {
  const query = reportQuery.parse(input);
  if (query.type === "trend") return trendChartData(query, transactions, accounts);
  if (query.type === "categories") return categoryChartData(query, transactions, accounts);
  return summarizeAccountTotals(transactions.flatMap(({ postings }) => postings), accounts);
}
