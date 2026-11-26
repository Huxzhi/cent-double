import { z } from "zod";
import { kinds } from "./transaction";
import type { TransactionProjection } from "./transaction-projection";

export const transactionFiltersSchema = z.object({
  kind: z.enum(kinds).optional(),
  accountKey: z.string().min(1).optional(),
  currency: z.string().min(1).optional(),
  tagKey: z.string().min(1).optional(),
});

export type TransactionFilters = z.infer<typeof transactionFiltersSchema>;

export const transactionRangeSchema = transactionFiltersSchema.extend({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export type TransactionRange = z.infer<typeof transactionRangeSchema>;

export function matchingPostings(row: TransactionProjection, { from, to, kind, tagKey, accountKey, currency }: TransactionRange) {
  const day = row.time.slice(0, 10);
  if ((from && day < from) || (to && day > to) || (kind && row.kind !== kind) || (tagKey && !row.tags.includes(tagKey))) return [];
  return accountKey || currency ? row.postings.filter((posting) =>
    (!accountKey || posting.accountKey === accountKey) && (!currency || posting.currency === currency)) : row.postings;
}
