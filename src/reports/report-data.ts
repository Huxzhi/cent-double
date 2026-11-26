import type { Posting } from "@/domain/posting";
import type { TransactionKind } from "@/domain/transaction";
import type { TransactionProjection } from "@/domain/transaction-projection";
import type { ReportBlock } from "@/app/store/report-fields";
import { matchingPostings } from "../domain/transaction-filters";
import type { TransactionRange } from "@/domain/transaction-filters";

export type ReportFilters = TransactionRange;
export type ReportTransaction = Pick<TransactionProjection, "time" | "kind" | "postings">;
export type FilteredReportTransaction = ReportTransaction & { readonly original: TransactionProjection };

export function blockUsesPostings(block: ReportBlock) {
  return block === "postingTotals" || block === "accountTotals";
}

export function filterReportTransactions(transactions: readonly TransactionProjection[], filters: ReportFilters): FilteredReportTransaction[] {
  const result: FilteredReportTransaction[] = [];

  for (const transaction of transactions) {
    const matching = matchingPostings(transaction, filters);
    if (matching.length) result.push({ time: transaction.time, kind: transaction.kind, postings: matching, original: transaction });
  }
  return result;
}

export function summarizeReport(transactions: readonly ReportTransaction[], collectAmounts: boolean) {
  const counts = new Map<TransactionKind, number>();
  const postings: Posting[] = [];
  for (const transaction of transactions) {
    counts.set(transaction.kind, (counts.get(transaction.kind) ?? 0) + 1);
    if (collectAmounts) for (const posting of transaction.postings) postings.push(posting);
  }
  return { count: transactions.length, counts, postings };
}

export type ReportData = ReturnType<typeof summarizeReport>;
