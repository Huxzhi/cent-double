import { z } from "zod";
import { transactionRangeSchema } from "./transaction-filters";
import type { TransactionProjection } from "./transaction-projection";
import { uuidV7Schema } from "./uuid-v7";

export const transactionPageSize = 200;
const cursorSchema = z.strictObject({ orderTime: z.number().int(), id: uuidV7Schema });
export type TransactionCursor = z.infer<typeof cursorSchema>;

export const transactionQuerySchema = transactionRangeSchema.extend({
  limit: z.number().int().min(1).max(transactionPageSize).optional(),
  cursor: cursorSchema.optional(),
}).strict().refine(({ from, to }) => !from || !to || from <= to, "Start date must be on or before the end date.");

export type TransactionQuery = z.infer<typeof transactionQuerySchema>;

export interface TransactionPage {
  readonly transactions: readonly TransactionProjection[];
  readonly nextCursor: TransactionCursor | null;
}
