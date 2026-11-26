import { z } from "zod";
import type { CurrencyFile } from "./currency";
import { transactionSchema, validateTransactionRules } from "./transaction";
import type { TransactionData, TransactionId } from "./transaction";
import { uuidV7Schema } from "./uuid-v7";

export type TransactionAction =
  | { readonly action: "set"; readonly payload: { readonly transactionId: TransactionId } & TransactionData }
  | { readonly action: "remove"; readonly payload: { readonly transactionId: TransactionId } };

export const transactionActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("set"), payload: transactionSchema.extend({ transactionId: uuidV7Schema }) }),
  z.strictObject({ action: z.literal("remove"), payload: z.strictObject({ transactionId: uuidV7Schema }) }),
]) satisfies z.ZodType<TransactionAction>;

export function validateChange(input: unknown, currencies: CurrencyFile): TransactionAction {
  const change = transactionActionSchema.parse(input);
  if (change.action === "set") validateTransactionRules(change.payload, currencies);
  return change;
}

export function referencedCurrencies(changes: readonly TransactionAction[]): Set<string> {
  return new Set(changes.flatMap((change) =>
    change.action === "set" ? change.payload.postings.map(({ currency }) => currency) : []));
}
